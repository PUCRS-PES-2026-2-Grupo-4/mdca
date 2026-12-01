package passwordreset

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/mail"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/golang-jwt/jwt/v5"
)

// ---- throttle ----

// The send count starts over only once a full 24h passed since the last send.
func TestRequestThrottleResetBoundary(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	send := func() RequestResult {
		t.Helper()
		res, err := f.svc.Request(ctx, "joao@example.com", f.solve())
		f.svc.Wait()
		if err != nil {
			t.Fatalf("unexpected error %v", err)
		}
		return res
	}
	// Five sends: the next cooldown is 1h.
	for _, cd := range []time.Duration{time.Minute, 5 * time.Minute, 15 * time.Minute, 30 * time.Minute, time.Hour} {
		send()
		f.clock.Advance(cd)
	}
	// 1h after the 5th send is still inside the 24h window: count goes on.
	f.clock.Advance(24*time.Hour - time.Hour - time.Second)
	if res := send(); res.RetryAfterSeconds != 3600 {
		t.Fatalf("24h-1s after the last send the count must go on, got retry %d", res.RetryAfterSeconds)
	}
	row, _ := f.store.get("joao@example.com")
	if row.SendCount != 6 {
		t.Fatalf("send_count = %d, want 6", row.SendCount)
	}
	// Exactly 24h after the last send it starts over.
	f.clock.Advance(24 * time.Hour)
	if res := send(); res.RetryAfterSeconds != 60 {
		t.Fatalf("24h after the last send the count must restart, got retry %d", res.RetryAfterSeconds)
	}
	row, _ = f.store.get("joao@example.com")
	if row.SendCount != 1 {
		t.Fatalf("send_count after reset = %d, want 1", row.SendCount)
	}
}

// Retry-After is rounded up, never down to 0 while still throttled.
func TestRequestRetryAfterRoundsUp(t *testing.T) {
	f := newFixture(t)
	if rec := f.request("joao@example.com"); rec.Code != http.StatusAccepted {
		t.Fatalf("first: %d", rec.Code)
	}
	f.clock.Advance(time.Minute - 500*time.Millisecond)
	rec := f.request("joao@example.com")
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") != "1" {
		t.Fatalf("got %d Retry-After=%q %s", rec.Code, rec.Header().Get("Retry-After"), rec.Body)
	}
	var body ThrottledResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body.RetryAfterSeconds != 1 {
		t.Fatalf("body %s", rec.Body)
	}
	// The 202 carries no Retry-After header, only the JSON field.
	f.clock.Advance(time.Second)
	if rec := f.request("joao@example.com"); rec.Code != http.StatusAccepted || rec.Header().Get("Retry-After") != "" {
		t.Fatalf("after the cooldown: %d Retry-After=%q", rec.Code, rec.Header().Get("Retry-After"))
	}
}

// Invalid e-mails and captchas are rejected before the throttle: they neither
// create a row nor consume a send.
func TestRequestRejectedInputDoesNotTouchThrottle(t *testing.T) {
	f := newFixture(t)
	long := strings.Repeat("a", 244) + "@example.com" // 256 chars
	b, _ := json.Marshal(RequestBody{Email: long, Altcha: f.solve()})
	if rec := f.do(http.MethodPost, "/api/v1/password-reset/request", string(b)); rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidEmail {
		t.Fatalf("256-char e-mail: %d %s", rec.Code, rec.Body)
	}
	b, _ = json.Marshal(RequestBody{Email: "joao@example.com", Altcha: "bm9wZQ=="})
	if rec := f.do(http.MethodPost, "/api/v1/password-reset/request", string(b)); rec.Code != http.StatusBadRequest {
		t.Fatalf("bad captcha: %d", rec.Code)
	}
	if len(f.store.rows) != 0 {
		t.Fatalf("rejected requests must not write: %+v", f.store.rows)
	}
	if rec := f.request("joao@example.com"); rec.Code != http.StatusAccepted {
		t.Fatalf("valid request after rejected ones: %d", rec.Code)
	}
}

// Concurrent requests for one e-mail: exactly one send gets through.
func TestRequestConcurrentSameEmail(t *testing.T) {
	f := newFixture(t)
	const n = 20
	payloads := make([]string, n)
	for i := range payloads {
		payloads[i] = f.solve()
	}
	var (
		wg        sync.WaitGroup
		mu        sync.Mutex
		ok, other int
		throttled int
	)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(p string) {
			defer wg.Done()
			_, err := f.svc.Request(context.Background(), "joao@example.com", p)
			var te *ThrottleError
			mu.Lock()
			defer mu.Unlock()
			switch {
			case err == nil:
				ok++
			case errors.As(err, &te):
				throttled++
			default:
				other++
			}
		}(payloads[i])
	}
	wg.Wait()
	f.svc.Wait()
	if ok != 1 || throttled != n-1 || other != 0 {
		t.Fatalf("ok=%d throttled=%d other=%d", ok, throttled, other)
	}
	if got := len(f.mailer.messages()); got != 1 {
		t.Fatalf("expected exactly one e-mail, got %d", got)
	}
}

// ---- async sending ----

type failingMailer struct {
	calls chan context.Context
}

func (m *failingMailer) Send(ctx context.Context, _ mail.Message) error {
	m.calls <- ctx
	return errors.New("smtp: connection refused")
}

// A failing e-mail send is only logged: the answer is still the neutral 202.
func TestRequestMailerErrorIsNotExposed(t *testing.T) {
	f := newFixture(t)
	m := &failingMailer{calls: make(chan context.Context, 1)}
	f.svc.mailer = m
	rec := f.request("joao@example.com")
	if rec.Code != http.StatusAccepted {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
	select {
	case <-m.calls:
	default:
		t.Fatal("mailer was not called")
	}
	// The code was stored even though delivery failed; the throttle applies.
	row, _ := f.store.get("joao@example.com")
	if row.CodeHash == nil || row.SendCount != 1 {
		t.Fatalf("unexpected row %+v", row)
	}
}

type blockingMailer struct {
	started chan context.Context
	release chan struct{}
}

func (m *blockingMailer) Send(ctx context.Context, _ mail.Message) error {
	m.started <- ctx
	<-m.release
	return nil
}

// The e-mail is sent in the background with its own bounded context: the
// client hanging up does not cancel it, and Wait waits for it.
func TestRequestSendOutlivesRequestContext(t *testing.T) {
	f := newFixture(t)
	m := &blockingMailer{started: make(chan context.Context, 1), release: make(chan struct{})}
	f.svc.mailer = m

	reqCtx, cancel := context.WithCancel(context.Background())
	if _, err := f.svc.Request(reqCtx, "joao@example.com", f.solve()); err != nil {
		t.Fatal(err)
	}
	cancel()

	var sendCtx context.Context
	select {
	case sendCtx = <-m.started:
	case <-time.After(5 * time.Second):
		t.Fatal("mailer was not called")
	}
	if sendCtx.Err() != nil {
		t.Fatalf("send context cancelled with the request: %v", sendCtx.Err())
	}
	if _, ok := sendCtx.Deadline(); !ok {
		t.Fatal("send context must have a deadline")
	}

	waited := make(chan struct{})
	go func() { f.svc.Wait(); close(waited) }()
	select {
	case <-waited:
		t.Fatal("Wait returned while an e-mail was still being sent")
	case <-time.After(20 * time.Millisecond):
	}
	close(m.release)
	select {
	case <-waited:
	case <-time.After(5 * time.Second):
		t.Fatal("Wait did not return after the send finished")
	}
}

// ---- verify ----

// Four wrong attempts leave the code usable; the fifth locks it.
func TestVerifyFourWrongAttemptsThenCorrect(t *testing.T) {
	f := newFixture(t)
	f.request("joao@example.com")
	code := f.lastCode()
	for i := 0; i < MaxAttempts-1; i++ {
		f.verify("joao@example.com", wrongCode(code))
	}
	if rec := f.verify("joao@example.com", code); rec.Code != http.StatusOK {
		t.Fatalf("correct code after %d wrong attempts: %d %s", MaxAttempts-1, rec.Code, rec.Body)
	}
}

// Attempts after the lockout do not count further or revive the code.
func TestVerifyAfterLockoutStaysLocked(t *testing.T) {
	f := newFixture(t)
	f.request("joao@example.com")
	code := f.lastCode()
	for i := 0; i < MaxAttempts+3; i++ {
		f.verify("joao@example.com", wrongCode(code))
	}
	row, _ := f.store.get("joao@example.com")
	if row.Attempts != MaxAttempts || row.CodeHash != nil || row.CodeExpiresAt != nil {
		t.Fatalf("unexpected row after lockout %+v", row)
	}
	if rec := f.verify("joao@example.com", code); rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidCode {
		t.Fatalf("correct code after lockout: %d %s", rec.Code, rec.Body)
	}
}

func TestVerifyCodeValidUntilJustBeforeExpiry(t *testing.T) {
	f := newFixture(t)
	f.request("joao@example.com")
	f.clock.Advance(CodeTTL - time.Second)
	if rec := f.verify("joao@example.com", " "+f.lastCode()+" "); rec.Code != http.StatusOK {
		t.Fatalf("code 1s before expiry: %d %s", rec.Code, rec.Body)
	}
}

// A code is bound to the e-mail it was sent to.
func TestVerifyCodeOfAnotherEmail(t *testing.T) {
	f := newFixture(t)
	f.users.add(&user.User{ID: 3, Username: "ana", Email: "ana@example.com", Status: "active"})
	f.request("joao@example.com")
	joaoCode := f.lastCode()
	f.request("ana@example.com")
	anaCode := f.lastCode()
	if joaoCode == anaCode {
		t.Skip("codes collided")
	}
	if rec := f.verify("ana@example.com", joaoCode); rec.Code != http.StatusBadRequest {
		t.Fatalf("another e-mail's code: %d", rec.Code)
	}
}

// Concurrent verifications of the right code: only one reset token.
func TestVerifyConcurrentSingleToken(t *testing.T) {
	f := newFixture(t)
	f.request("joao@example.com")
	code := f.lastCode()
	const n = 10
	var (
		wg sync.WaitGroup
		mu sync.Mutex
		ok int
	)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := f.svc.Verify(context.Background(), "joao@example.com", code); err == nil {
				mu.Lock()
				ok++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	if ok != 1 {
		t.Fatalf("expected one successful verify, got %d", ok)
	}
}

// ---- confirm ----

func TestConfirmTokenValidUntilJustBeforeExpiry(t *testing.T) {
	f := newFixture(t)
	token := f.resetToken()
	f.clock.Advance(TokenTTL - time.Second)
	if rec := f.confirm(token, "nova-senha"); rec.Code != http.StatusOK {
		t.Fatalf("token 1s before expiry: %d %s", rec.Code, rec.Body)
	}
}

// Concurrent confirms with one token: exactly one password change.
func TestConfirmConcurrentSingleUse(t *testing.T) {
	f := newFixture(t)
	token := f.resetToken()
	const n = 5
	var (
		wg sync.WaitGroup
		mu sync.Mutex
		ok int
	)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if err := f.svc.Confirm(context.Background(), token, "nova-senha-"+string(rune('a'+i))); err == nil {
				mu.Lock()
				ok++
				mu.Unlock()
			}
		}(i)
	}
	wg.Wait()
	if ok != 1 || len(f.users.updated) != 1 {
		t.Fatalf("successes=%d updates=%d, want 1/1", ok, len(f.users.updated))
	}
}

// The reset state stores the user it was issued for: a token naming another
// account whose e-mail normalizes to the same row is rejected.
func TestConfirmRejectsTokenForAnotherUserSameRow(t *testing.T) {
	f := newFixture(t)
	f.resetToken()
	row, _ := f.store.get("joao@example.com")
	// Another active account whose e-mail differs only in case.
	f.users.add(&user.User{ID: 3, Username: "joao2", Email: "JOAO@EXAMPLE.COM", Status: "active"})
	now := f.clock.Now()
	forged, err := jwt.NewWithClaims(jwt.SigningMethodHS256, resetClaims{Type: TokenType, RegisteredClaims: jwt.RegisteredClaims{
		Subject: "3", ID: *row.ResetTokenID, ExpiresAt: jwt.NewNumericDate(now.Add(time.Minute)),
	}}).SignedString([]byte(testSecret))
	if err != nil {
		t.Fatal(err)
	}
	if rec := f.confirm(forged, "nova-senha"); rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidToken {
		t.Fatalf("token for another user: %d %s", rec.Code, rec.Body)
	}
	if len(f.users.updated) != 0 {
		t.Fatal("no password may change")
	}
}

// Only HS256 is accepted, even when signed with the right secret.
func TestConfirmRejectsOtherAlgorithms(t *testing.T) {
	f := newFixture(t)
	f.resetToken()
	row, _ := f.store.get("joao@example.com")
	claims := resetClaims{Type: TokenType, RegisteredClaims: jwt.RegisteredClaims{
		Subject: "1", ID: *row.ResetTokenID, ExpiresAt: jwt.NewNumericDate(f.clock.Now().Add(time.Minute)),
	}}
	hs512, err := jwt.NewWithClaims(jwt.SigningMethodHS512, claims).SignedString([]byte(testSecret))
	if err != nil {
		t.Fatal(err)
	}
	none, err := jwt.NewWithClaims(jwt.SigningMethodNone, claims).SignedString(jwt.UnsafeAllowNoneSignatureType)
	if err != nil {
		t.Fatal(err)
	}
	for name, token := range map[string]string{"HS512": hs512, "none": none} {
		if rec := f.confirm(token, "nova-senha"); rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidToken {
			t.Errorf("%s: %d %s", name, rec.Code, rec.Body)
		}
	}
	if len(f.users.updated) != 0 {
		t.Fatal("no password may change")
	}
}
