package passwordreset

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/captcha"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/mail"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/uptrace/bun"
	"golang.org/x/crypto/bcrypt"
)

const testSecret = "test_secret"

// ---- fakes ----

type fakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

type fakeStore struct {
	mu   sync.Mutex
	rows map[string]Record
	// failSave, when set, makes the final save fail after fn succeeded, like
	// a failing UPDATE or COMMIT: nothing fn wrote through the tx is kept.
	failSave error
}

// fakeTx stands for the transaction Mutate runs fn in. Writes made through it
// are staged and applied only when the transaction commits.
type fakeTx struct {
	bun.IDB // nil: the fakes never run SQL
	active  bool
	pending []func()
}

func newFakeStore() *fakeStore { return &fakeStore{rows: map[string]Record{}} }

func (s *fakeStore) Mutate(_ context.Context, email string, fn func(tx bun.IDB, rec *Record) error) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.rows[email]
	if !ok {
		rec = Record{Email: email}
	}
	tx := &fakeTx{active: true}
	err := fn(tx, &rec)
	tx.active = false
	if err != nil {
		return err
	}
	if s.failSave != nil {
		return s.failSave
	}
	s.rows[email] = rec
	for _, apply := range tx.pending {
		apply()
	}
	return nil
}

func (s *fakeStore) get(email string) (Record, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.rows[email]
	return rec, ok
}

type fakeUsers struct {
	mu   sync.Mutex
	byID map[int64]*user.User
	// updated holds the users as committed by each password change.
	updated []user.User
	// outsideTx counts SetPassword calls not made through an open fakeTx.
	outsideTx int
	// wholeRow counts whole-row writes (Update), which the flows must not use.
	wholeRow int
}

func (f *fakeUsers) add(u *user.User) { f.byID[u.ID] = u }

func (f *fakeUsers) GetByID(_ context.Context, id int64) (*user.User, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	u, ok := f.byID[id]
	if !ok {
		return nil, nil
	}
	cp := *u
	return &cp, nil
}

func (f *fakeUsers) GetByEmailInsensitive(_ context.Context, email string) (*user.User, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, u := range f.byID {
		if strings.EqualFold(u.Email, email) {
			cp := *u
			return &cp, nil
		}
	}
	return nil, nil
}

// SetPassword mirrors UPDATE users SET password_hash, refresh_token = NULL
// WHERE id = ? AND status = 'active': the match is checked now, the write
// lands when the transaction commits.
func (f *fakeUsers) SetPassword(_ context.Context, db bun.IDB, id int64, passwordHash string) (bool, error) {
	f.mu.Lock()
	u, ok := f.byID[id]
	match := ok && u.Status == "active"
	f.mu.Unlock()
	if !match {
		return false, nil
	}
	apply := func() {
		f.mu.Lock()
		defer f.mu.Unlock()
		u := f.byID[id]
		u.PasswordHash = passwordHash
		u.RefreshToken = nil
		f.updated = append(f.updated, *u)
	}
	if tx, isTx := db.(*fakeTx); isTx && tx.active {
		tx.pending = append(tx.pending, apply)
	} else {
		f.mu.Lock()
		f.outsideTx++
		f.mu.Unlock()
		apply()
	}
	return true, nil
}

type recordingMailer struct {
	mu   sync.Mutex
	sent []mail.Message
}

func (m *recordingMailer) Send(_ context.Context, msg mail.Message) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.sent = append(m.sent, msg)
	return nil
}

func (m *recordingMailer) messages() []mail.Message {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([]mail.Message(nil), m.sent...)
}

// ---- fixture ----

type fixture struct {
	t       *testing.T
	clock   *fakeClock
	store   *fakeStore
	users   *fakeUsers
	mailer  *recordingMailer
	captcha *captcha.Service
	svc     *Service
	router  *gin.Engine
}

func newFixture(t *testing.T) *fixture {
	t.Helper()
	gin.SetMode(gin.TestMode)
	f := &fixture{
		t:      t,
		clock:  &fakeClock{t: time.Date(2026, 11, 26, 12, 0, 0, 0, time.UTC)},
		store:  newFakeStore(),
		users:  &fakeUsers{byID: map[int64]*user.User{}},
		mailer: &recordingMailer{},
	}
	f.captcha = captcha.New(testSecret, captcha.Options{MaxNumber: 20, Now: f.clock.Now})
	f.svc = NewService(f.store, f.users, f.captcha, f.mailer, testSecret)
	f.svc.now = f.clock.Now
	f.router = gin.New()
	NewHandler(f.svc).Routes(f.router.Group("/api/v1"))

	f.users.add(&user.User{ID: 1, Username: "joao", Email: "Joao@Example.com", PasswordHash: "old-hash", Roles: []string{"finance"}, Status: "active", RefreshToken: strPtr("refresh")})
	f.users.add(&user.User{ID: 2, Username: "maria", Email: "maria@example.com", PasswordHash: "old-hash", Roles: []string{"finance"}, Status: "inactive"})
	return f
}

func strPtr(s string) *string { return &s }

func (f *fixture) do(method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	f.router.ServeHTTP(rec, req)
	return rec
}

func (f *fixture) solve() string {
	f.t.Helper()
	ch, err := f.svc.Challenge()
	if err != nil {
		f.t.Fatal(err)
	}
	payload, ok := captcha.Solve(ch)
	if !ok {
		f.t.Fatal("captcha has no solution")
	}
	return payload
}

func (f *fixture) requestBody(email string) string {
	b, _ := json.Marshal(RequestBody{Email: email, Altcha: f.solve()})
	return string(b)
}

func (f *fixture) request(email string) *httptest.ResponseRecorder {
	f.t.Helper()
	rec := f.do(http.MethodPost, "/api/v1/password-reset/request", f.requestBody(email))
	f.svc.Wait()
	return rec
}

var codeRe = regexp.MustCompile(`\b(\d{6})\b`)

func (f *fixture) lastCode() string {
	f.t.Helper()
	msgs := f.mailer.messages()
	if len(msgs) == 0 {
		f.t.Fatal("no e-mail sent")
	}
	m := codeRe.FindStringSubmatch(msgs[len(msgs)-1].Text)
	if m == nil {
		f.t.Fatalf("no code in e-mail: %q", msgs[len(msgs)-1].Text)
	}
	return m[1]
}

func (f *fixture) verify(email, code string) *httptest.ResponseRecorder {
	b, _ := json.Marshal(VerifyBody{Email: email, Code: code})
	return f.do(http.MethodPost, "/api/v1/password-reset/verify", string(b))
}

func (f *fixture) confirm(token, password string) *httptest.ResponseRecorder {
	b, _ := json.Marshal(ConfirmBody{ResetToken: token, Password: password})
	return f.do(http.MethodPost, "/api/v1/password-reset/confirm", string(b))
}

func (f *fixture) resetToken() string {
	f.t.Helper()
	if rec := f.request("joao@example.com"); rec.Code != http.StatusAccepted {
		f.t.Fatalf("request: %d %s", rec.Code, rec.Body)
	}
	rec := f.verify("joao@example.com", f.lastCode())
	if rec.Code != http.StatusOK {
		f.t.Fatalf("verify: %d %s", rec.Code, rec.Body)
	}
	var res VerifyResult
	_ = json.Unmarshal(rec.Body.Bytes(), &res)
	return res.ResetToken
}

func wrongCode(code string) string {
	n, _ := strconv.Atoi(code)
	return fmt.Sprintf("%06d", (n+1)%1_000_000)
}

func errorOf(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var body struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("bad error body %s", rec.Body)
	}
	return body.Error
}

// ---- request ----

func TestCooldownSchedule(t *testing.T) {
	want := []time.Duration{0, time.Minute, 5 * time.Minute, 15 * time.Minute, 30 * time.Minute, time.Hour, time.Hour}
	for n, d := range want {
		if got := Cooldown(n); got != d {
			t.Errorf("Cooldown(%d) = %v, want %v", n, got, d)
		}
	}
}

func TestRequestThrottleWithClock(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	request := func() (RequestResult, error) {
		res, err := f.svc.Request(ctx, "joao@example.com", f.solve())
		f.svc.Wait()
		return res, err
	}
	expectBlocked := func(wantRetry int) {
		t.Helper()
		_, err := request()
		te, ok := err.(*ThrottleError)
		if !ok || te.RetryAfter != wantRetry {
			t.Fatalf("expected throttle with retry %d, got %v", wantRetry, err)
		}
	}

	// n-th send -> cooldown before the next: 1, 5, 15, 30, 60, 60 minutes.
	cooldowns := []time.Duration{time.Minute, 5 * time.Minute, 15 * time.Minute, 30 * time.Minute, time.Hour, time.Hour}
	for i, cd := range cooldowns {
		res, err := request()
		if err != nil {
			t.Fatalf("send %d: unexpected error %v", i+1, err)
		}
		if res.RetryAfterSeconds != int(cd.Seconds()) || res.Message != MsgRequested {
			t.Fatalf("send %d: got %+v, want retry %v", i+1, res, cd)
		}
		expectBlocked(int(cd.Seconds()))
		f.clock.Advance(cd - time.Second)
		expectBlocked(1)
		f.clock.Advance(time.Second)
	}
	if got := len(f.mailer.messages()); got != len(cooldowns) {
		t.Fatalf("expected %d e-mails, got %d", len(cooldowns), got)
	}
	rec, _ := f.store.get("joao@example.com")
	if rec.SendCount != 6 {
		t.Fatalf("send_count = %d", rec.SendCount)
	}

	// Blocked requests don't change the throttle state.
	res, err := request()
	if err != nil || res.RetryAfterSeconds != 3600 {
		t.Fatalf("7th send: %+v %v", res, err)
	}

	// 24h after the last send the count starts over.
	f.clock.Advance(24 * time.Hour)
	res, err = request()
	if err != nil || res.RetryAfterSeconds != 60 {
		t.Fatalf("after 24h: %+v %v", res, err)
	}
	rec, _ = f.store.get("joao@example.com")
	if rec.SendCount != 1 {
		t.Fatalf("send_count after reset = %d", rec.SendCount)
	}
}

func TestRequestThrottledResponse(t *testing.T) {
	f := newFixture(t)
	if rec := f.request("joao@example.com"); rec.Code != http.StatusAccepted {
		t.Fatalf("first: %d %s", rec.Code, rec.Body)
	}
	f.clock.Advance(20 * time.Second)
	rec := f.request("JOAO@example.com ")
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("second: %d %s", rec.Code, rec.Body)
	}
	if got := rec.Header().Get("Retry-After"); got != "40" {
		t.Errorf("Retry-After = %q", got)
	}
	if got, want := rec.Body.String(), `{"error":"Aguarde antes de solicitar um novo código.","retry_after_seconds":40}`; got != want {
		t.Errorf("body = %s, want %s", got, want)
	}
	if len(f.mailer.messages()) != 1 {
		t.Errorf("throttled request must not send")
	}
}

func TestRequestSameAnswerForUnknownEmail(t *testing.T) {
	f := newFixture(t)
	known := f.request("  JOAO@example.com")
	unknown := f.request("ninguem@example.com")
	if known.Code != http.StatusAccepted || unknown.Code != http.StatusAccepted {
		t.Fatalf("codes: %d / %d", known.Code, unknown.Code)
	}
	if known.Body.String() != unknown.Body.String() {
		t.Fatalf("answers differ:\n%s\n%s", known.Body, unknown.Body)
	}
	want := `{"message":"Se o e-mail estiver cadastrado, enviaremos um código de verificação.","retry_after_seconds":60}`
	if unknown.Body.String() != want {
		t.Fatalf("body = %s", unknown.Body)
	}

	msgs := f.mailer.messages()
	if len(msgs) != 1 || msgs[0].To != "Joao@Example.com" {
		t.Fatalf("expected one e-mail to the stored address, got %+v", msgs)
	}
	rec, ok := f.store.get("ninguem@example.com")
	if !ok || rec.SendCount != 1 || rec.LastSentAt == nil || rec.CodeHash != nil || rec.UserID != nil {
		t.Fatalf("unknown e-mail must be throttled without a code: %+v", rec)
	}
	// Unknown e-mails are throttled too.
	if rec := f.request("ninguem@example.com"); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("unknown repeat: %d", rec.Code)
	}
}

func TestRequestInactiveUserGetsNoEmail(t *testing.T) {
	f := newFixture(t)
	rec := f.request("maria@example.com")
	if rec.Code != http.StatusAccepted {
		t.Fatalf("got %d", rec.Code)
	}
	if len(f.mailer.messages()) != 0 {
		t.Fatal("inactive user must not receive a code")
	}
	row, _ := f.store.get("maria@example.com")
	if row.SendCount != 1 || row.CodeHash != nil {
		t.Fatalf("unexpected row %+v", row)
	}
}

func TestRequestEmailContent(t *testing.T) {
	f := newFixture(t)
	f.request("joao@example.com")
	msg := f.mailer.messages()[0]
	code := f.lastCode()
	for _, want := range []string{"Olá, joao!", "Seu código de verificação é: " + code, "10 minutos", "ignore este e-mail"} {
		if !strings.Contains(msg.Text, want) {
			t.Errorf("e-mail text missing %q:\n%s", want, msg.Text)
		}
	}
	if msg.Subject == "" {
		t.Error("missing subject")
	}
	row, _ := f.store.get("joao@example.com")
	if row.CodeHash == nil || strings.Contains(*row.CodeHash, code) || *row.CodeHash == code {
		t.Fatal("only a hash of the code may be stored")
	}
	if row.CodeExpiresAt == nil || !row.CodeExpiresAt.Equal(f.clock.Now().Add(10*time.Minute)) {
		t.Fatalf("code must expire in 10 minutes: %v", row.CodeExpiresAt)
	}
}

func TestRequestValidation(t *testing.T) {
	f := newFixture(t)
	post := func(body string) *httptest.ResponseRecorder {
		return f.do(http.MethodPost, "/api/v1/password-reset/request", body)
	}

	for _, email := range []string{"", "   ", "not-an-email", "a@b.com\r\nBcc: x@y.z", "João <joao@example.com>"} {
		b, _ := json.Marshal(RequestBody{Email: email, Altcha: f.solve()})
		rec := post(string(b))
		if rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidEmail {
			t.Errorf("email %q: got %d %s", email, rec.Code, rec.Body)
		}
	}
	if rec := post(`{`); rec.Code != http.StatusBadRequest {
		t.Errorf("bad json: %d", rec.Code)
	}

	captchaCases := map[string]string{
		"missing": "",
		"garbage": "bm90LWpzb24=",
	}
	for name, altcha := range captchaCases {
		b, _ := json.Marshal(RequestBody{Email: "joao@example.com", Altcha: altcha})
		rec := post(string(b))
		if rec.Code != http.StatusBadRequest || errorOf(t, rec) != "Captcha inválido ou expirado." {
			t.Errorf("captcha %s: got %d %s", name, rec.Code, rec.Body)
		}
	}

	// Expired: solved, but submitted after the 5-minute TTL.
	expired := f.solve()
	f.clock.Advance(5 * time.Minute)
	b, _ := json.Marshal(RequestBody{Email: "joao@example.com", Altcha: expired})
	if rec := post(string(b)); rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidCaptcha {
		t.Errorf("expired captcha: got %d %s", rec.Code, rec.Body)
	}

	// Replayed: the same solution twice.
	payload := f.solve()
	b, _ = json.Marshal(RequestBody{Email: "joao@example.com", Altcha: payload})
	if rec := post(string(b)); rec.Code != http.StatusAccepted {
		t.Fatalf("first use: got %d %s", rec.Code, rec.Body)
	}
	f.svc.Wait()
	f.clock.Advance(time.Minute)
	b, _ = json.Marshal(RequestBody{Email: "joao@example.com", Altcha: payload})
	if rec := post(string(b)); rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidCaptcha {
		t.Errorf("replayed captcha: got %d %s", rec.Code, rec.Body)
	}
	if n := len(f.mailer.messages()); n != 1 {
		t.Fatalf("only the valid request may send, got %d", n)
	}
}

func TestChallengeEndpoint(t *testing.T) {
	f := newFixture(t)
	rec := f.do(http.MethodGet, "/api/v1/password-reset/challenge", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d", rec.Code)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Errorf("Cache-Control = %q", rec.Header().Get("Cache-Control"))
	}
	var ch captcha.Challenge
	if err := json.Unmarshal(rec.Body.Bytes(), &ch); err != nil {
		t.Fatal(err)
	}
	if ch.Algorithm != "SHA-256" || ch.MaxNumber != 20 || ch.Challenge == "" || ch.Signature == "" ||
		!strings.Contains(ch.Salt, "?expires=") {
		t.Fatalf("unexpected challenge %+v", ch)
	}
	var raw map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &raw)
	for _, key := range []string{"algorithm", "challenge", "maxnumber", "salt", "signature"} {
		if _, ok := raw[key]; !ok {
			t.Errorf("missing key %q", key)
		}
	}
}

func TestGenerateCode(t *testing.T) {
	for i := 0; i < 200; i++ {
		code, err := generateCode()
		if err != nil {
			t.Fatal(err)
		}
		if len(code) != 6 || strings.Trim(code, "0123456789") != "" {
			t.Fatalf("bad code %q", code)
		}
	}
}

// ---- verify ----

func TestVerifySuccessAndSingleUse(t *testing.T) {
	f := newFixture(t)
	f.request("joao@example.com")
	code := f.lastCode()

	rec := f.verify(" JOAO@example.com", code)
	if rec.Code != http.StatusOK {
		t.Fatalf("verify: %d %s", rec.Code, rec.Body)
	}
	var res VerifyResult
	_ = json.Unmarshal(rec.Body.Bytes(), &res)
	if res.ExpiresIn != 600 || res.ResetToken == "" {
		t.Fatalf("unexpected result %s", rec.Body)
	}

	claims := &resetClaims{}
	if _, err := jwt.ParseWithClaims(res.ResetToken, claims, func(*jwt.Token) (any, error) { return []byte(testSecret), nil },
		jwt.WithTimeFunc(f.clock.Now)); err != nil {
		t.Fatal(err)
	}
	if claims.Type != "password_reset" || claims.Subject != "1" || claims.ID == "" ||
		!claims.ExpiresAt.Time.Equal(f.clock.Now().Add(10*time.Minute)) {
		t.Fatalf("unexpected claims %+v", claims)
	}
	row, _ := f.store.get("joao@example.com")
	if row.ResetTokenID == nil || *row.ResetTokenID != claims.ID || row.CodeHash != nil {
		t.Fatalf("unexpected row %+v", row)
	}

	// The code is single use.
	if rec := f.verify("joao@example.com", code); rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidCode {
		t.Fatalf("reused code: %d %s", rec.Code, rec.Body)
	}
}

func TestVerifyFailuresAre400(t *testing.T) {
	f := newFixture(t)
	cases := map[string]string{
		"no row":   `{"email":"ninguem@example.com","code":"123456"}`,
		"no email": `{"code":"123456"}`,
		"no code":  `{"email":"joao@example.com"}`,
		"bad json": `{`,
	}
	for name, body := range cases {
		rec := f.do(http.MethodPost, "/api/v1/password-reset/verify", body)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("%s: got %d", name, rec.Code)
		}
	}
	// Unknown e-mail that did request a code: still nothing to verify.
	f.request("ninguem@example.com")
	if rec := f.verify("ninguem@example.com", "123456"); rec.Code != http.StatusBadRequest {
		t.Errorf("unknown e-mail: got %d", rec.Code)
	}
}

func TestVerifyExpiredCode(t *testing.T) {
	f := newFixture(t)
	f.request("joao@example.com")
	code := f.lastCode()
	f.clock.Advance(10 * time.Minute)
	rec := f.verify("joao@example.com", code)
	if rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidCode {
		t.Fatalf("expired code: %d %s", rec.Code, rec.Body)
	}
}

func TestVerifyLockoutAfterFiveAttempts(t *testing.T) {
	f := newFixture(t)
	f.request("joao@example.com")
	code := f.lastCode()

	for i := 1; i <= 5; i++ {
		rec := f.verify("joao@example.com", wrongCode(code))
		if rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidCode {
			t.Fatalf("attempt %d: %d %s", i, rec.Code, rec.Body)
		}
		row, _ := f.store.get("joao@example.com")
		if i < 5 && row.Attempts != i {
			t.Fatalf("attempt %d: attempts = %d", i, row.Attempts)
		}
	}
	row, _ := f.store.get("joao@example.com")
	if row.CodeHash != nil {
		t.Fatal("code must be invalidated after 5 wrong attempts")
	}
	if rec := f.verify("joao@example.com", code); rec.Code != http.StatusBadRequest {
		t.Fatalf("correct code after lockout: %d", rec.Code)
	}

	// A new code (after the cooldown) works again.
	f.clock.Advance(time.Minute)
	f.request("joao@example.com")
	if rec := f.verify("joao@example.com", f.lastCode()); rec.Code != http.StatusOK {
		t.Fatalf("new code: %d %s", rec.Code, rec.Body)
	}
}

func TestNewCodeReplacesOld(t *testing.T) {
	f := newFixture(t)
	f.request("joao@example.com")
	first := f.lastCode()
	f.verify("joao@example.com", wrongCode(first))
	tokenRec := f.verify("joao@example.com", first)
	var res VerifyResult
	_ = json.Unmarshal(tokenRec.Body.Bytes(), &res)

	f.clock.Advance(time.Minute)
	f.request("joao@example.com")
	second := f.lastCode()
	row, _ := f.store.get("joao@example.com")
	if row.Attempts != 0 || row.ResetTokenID != nil || row.CodeHash == nil {
		t.Fatalf("new code must reset attempts and token: %+v", row)
	}
	// The token issued for the previous code is no longer valid.
	if rec := f.confirm(res.ResetToken, "nova-senha"); rec.Code != http.StatusBadRequest {
		t.Fatalf("old token after new request: %d", rec.Code)
	}
	if first != second {
		if rec := f.verify("joao@example.com", first); rec.Code != http.StatusBadRequest {
			t.Fatalf("old code: %d", rec.Code)
		}
	}
	if rec := f.verify("joao@example.com", second); rec.Code != http.StatusOK {
		t.Fatalf("new code: %d", rec.Code)
	}
}

// ---- confirm ----

func TestConfirmSuccessAndSingleUse(t *testing.T) {
	f := newFixture(t)
	token := f.resetToken()

	rec := f.confirm(token, "nova-senha")
	if rec.Code != http.StatusOK {
		t.Fatalf("confirm: %d %s", rec.Code, rec.Body)
	}
	if rec.Body.String() != `{"message":"Senha redefinida com sucesso."}` {
		t.Fatalf("body %s", rec.Body)
	}
	u, _ := f.users.GetByID(context.Background(), 1)
	if bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte("nova-senha")) != nil {
		t.Fatal("password hash not updated")
	}
	if u.RefreshToken != nil {
		t.Fatal("refresh token must be cleared (sessions ended)")
	}
	row, _ := f.store.get("joao@example.com")
	if row.ResetTokenID != nil || row.CodeHash != nil || row.Attempts != 0 {
		t.Fatalf("reset state not cleared: %+v", row)
	}
	if row.SendCount != 1 || row.LastSentAt == nil {
		t.Fatalf("throttle state must be kept: %+v", row)
	}

	// Single use.
	rec = f.confirm(token, "outra-senha")
	if rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidToken {
		t.Fatalf("reused token: %d %s", rec.Code, rec.Body)
	}
	if len(f.users.updated) != 1 {
		t.Fatalf("expected exactly one user update, got %d", len(f.users.updated))
	}
	if f.users.outsideTx != 0 || f.users.wholeRow != 0 {
		t.Fatalf("the password must be set by the targeted write inside the reset transaction (outside tx: %d, whole row: %d)",
			f.users.outsideTx, f.users.wholeRow)
	}
}

// If saving the reset row fails (final UPDATE or COMMIT), the new password is
// rolled back with it, and the token stays usable for a retry.
func TestConfirmPasswordAndTokenCommitTogether(t *testing.T) {
	f := newFixture(t)
	token := f.resetToken()
	f.store.failSave = errors.New("commit failed")
	if rec := f.confirm(token, "nova-senha"); rec.Code != http.StatusInternalServerError {
		t.Fatalf("failed save: %d %s", rec.Code, rec.Body)
	}
	u, _ := f.users.GetByID(context.Background(), 1)
	if u.PasswordHash != "old-hash" || u.RefreshToken == nil || len(f.users.updated) != 0 {
		t.Fatalf("password changed although the reset was rolled back: %+v", u)
	}
	row, _ := f.store.get("joao@example.com")
	if row.ResetTokenID == nil {
		t.Fatal("reset state must be untouched by the failed save")
	}

	f.store.failSave = nil
	if rec := f.confirm(token, "nova-senha"); rec.Code != http.StatusOK {
		t.Fatalf("retry: %d %s", rec.Code, rec.Body)
	}
	if rec := f.confirm(token, "outra-senha"); rec.Code != http.StatusBadRequest {
		t.Fatalf("token reused after success: %d %s", rec.Code, rec.Body)
	}
	if len(f.users.updated) != 1 {
		t.Fatalf("expected exactly one password change, got %d", len(f.users.updated))
	}
}

// A ban that lands after Confirm read the user (status still active) wins:
// the conditioned write matches no active user, nothing is changed and the
// token is not consumed.
func TestConfirmUserBannedMeanwhile(t *testing.T) {
	f := newFixture(t)
	token := f.resetToken()
	f.svc.users = banOnFirstSetPassword{f.users}
	if rec := f.confirm(token, "nova-senha"); rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidToken {
		t.Fatalf("banned meanwhile: %d %s", rec.Code, rec.Body)
	}
	u, _ := f.users.GetByID(context.Background(), 1)
	if u.Status != "banned" || u.PasswordHash != "old-hash" || len(f.users.updated) != 0 {
		t.Fatalf("ban undone or password changed: %+v", u)
	}
	row, _ := f.store.get("joao@example.com")
	if row.ResetTokenID == nil {
		t.Fatal("the failed confirm must roll back")
	}
}

// banOnFirstSetPassword bans user 1 right before the password write, i.e.
// after Confirm's own GetByID saw an active user.
type banOnFirstSetPassword struct{ *fakeUsers }

func (b banOnFirstSetPassword) SetPassword(ctx context.Context, db bun.IDB, id int64, hash string) (bool, error) {
	b.mu.Lock()
	b.byID[1].Status = "banned"
	b.mu.Unlock()
	return b.fakeUsers.SetPassword(ctx, db, id, hash)
}

func TestConfirmShortPassword(t *testing.T) {
	f := newFixture(t)
	token := f.resetToken()
	rec := f.confirm(token, "12345")
	if rec.Code != http.StatusBadRequest || errorOf(t, rec) != "Senha deve ter pelo menos 6 caracteres." {
		t.Fatalf("short password: %d %s", rec.Code, rec.Body)
	}
	// The token survives a validation error.
	if rec := f.confirm(token, "123456"); rec.Code != http.StatusOK {
		t.Fatalf("valid confirm after short password: %d %s", rec.Code, rec.Body)
	}
}

func TestConfirmRejectsBadTokens(t *testing.T) {
	f := newFixture(t)
	valid := f.resetToken()
	row, _ := f.store.get("joao@example.com")
	jti := *row.ResetTokenID

	sign := func(claims jwt.Claims, secret string) string {
		raw, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(secret))
		if err != nil {
			t.Fatal(err)
		}
		return raw
	}
	now := f.clock.Now()
	std := func(exp time.Time) jwt.RegisteredClaims {
		return jwt.RegisteredClaims{Subject: "1", ID: jti, IssuedAt: jwt.NewNumericDate(now), ExpiresAt: jwt.NewNumericDate(exp)}
	}

	cases := map[string]string{
		"empty":        "",
		"garbage":      "not.a.jwt",
		"access type":  sign(resetClaims{Type: "access", RegisteredClaims: std(now.Add(time.Hour))}, testSecret),
		"refresh type": sign(resetClaims{Type: "refresh", RegisteredClaims: std(now.Add(time.Hour))}, testSecret),
		"other secret": sign(resetClaims{Type: TokenType, RegisteredClaims: std(now.Add(time.Hour))}, "other"),
		"wrong jti": sign(resetClaims{Type: TokenType, RegisteredClaims: jwt.RegisteredClaims{
			Subject: "1", ID: "deadbeef", ExpiresAt: jwt.NewNumericDate(now.Add(time.Hour)),
		}}, testSecret),
		"no exp": sign(resetClaims{Type: TokenType, RegisteredClaims: jwt.RegisteredClaims{Subject: "1", ID: jti}}, testSecret),
		"other user": sign(resetClaims{Type: TokenType, RegisteredClaims: jwt.RegisteredClaims{
			Subject: "2", ID: jti, ExpiresAt: jwt.NewNumericDate(now.Add(time.Hour)),
		}}, testSecret),
	}
	for name, token := range cases {
		rec := f.confirm(token, "nova-senha")
		if rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidToken {
			t.Errorf("%s: got %d %s", name, rec.Code, rec.Body)
		}
	}

	// Expired.
	f.clock.Advance(10 * time.Minute)
	if rec := f.confirm(valid, "nova-senha"); rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidToken {
		t.Errorf("expired: got %d %s", rec.Code, rec.Body)
	}
	if len(f.users.updated) != 0 {
		t.Fatal("no password may change")
	}
}

func TestConfirmRejectsInactiveUser(t *testing.T) {
	f := newFixture(t)
	token := f.resetToken()
	f.users.byID[1].Status = "banned"
	if rec := f.confirm(token, "nova-senha"); rec.Code != http.StatusBadRequest {
		t.Fatalf("banned user: %d", rec.Code)
	}
}

// bcrypt rejects passwords over 72 bytes: that is a client error, not a 500.
func TestConfirmTooLongPassword(t *testing.T) {
	f := newFixture(t)
	token := f.resetToken()
	rec := f.confirm(token, strings.Repeat("a", MaxPasswordLen+1))
	if rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgLongPassword {
		t.Fatalf("73-byte password: %d %s", rec.Code, rec.Body)
	}
	if rec := f.confirm(token, strings.Repeat("a", MaxPasswordLen)); rec.Code != http.StatusOK {
		t.Fatalf("72-byte password: %d %s", rec.Code, rec.Body)
	}
}
