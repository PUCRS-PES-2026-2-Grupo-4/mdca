package mail

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/apperr"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/gin-gonic/gin"
)

type fakeSettingsStore struct {
	row *StoredSettings
}

func (s *fakeSettingsStore) Get(context.Context) (*StoredSettings, error) {
	if s.row == nil {
		return nil, nil
	}
	cp := *s.row
	return &cp, nil
}

func (s *fakeSettingsStore) Save(_ context.Context, row *StoredSettings) error {
	cp := *row
	s.row = &cp
	return nil
}

// fakeAuth maps "Bearer <name>" to a user.
type fakeAuth struct {
	users map[string]user.DTO
}

func (a fakeAuth) CurrentUser(_ context.Context, header string) (user.DTO, error) {
	u, ok := a.users[strings.TrimPrefix(header, "Bearer ")]
	if !ok || !strings.HasPrefix(header, "Bearer ") {
		return user.DTO{}, apperr.Authentication("Token inválido")
	}
	return u, nil
}

type recordingSender struct {
	sent     []Message
	settings []Settings
	err      error
}

func (s *recordingSender) Send(_ context.Context, st Settings, msg Message) error {
	if s.err != nil {
		return s.err
	}
	s.sent = append(s.sent, msg)
	s.settings = append(s.settings, st)
	return nil
}

type settingsFixture struct {
	router *gin.Engine
	store  *fakeSettingsStore
	sender *recordingSender
	cipher *Cipher
}

func newSettingsFixture(t *testing.T) *settingsFixture {
	t.Helper()
	gin.SetMode(gin.TestMode)
	cipher, err := NewCipher("", "test_secret")
	if err != nil {
		t.Fatal(err)
	}
	f := &settingsFixture{store: &fakeSettingsStore{}, sender: &recordingSender{}, cipher: cipher}
	svc := NewSettingsService(f.store, cipher, f.sender)
	svc.now = func() time.Time { return time.Date(2026, 11, 26, 12, 0, 0, 0, time.UTC) }
	auth := fakeAuth{users: map[string]user.DTO{
		"admin":   {ID: 1, Email: "admin@mdca.test", Roles: []string{"admin"}},
		"finance": {ID: 2, Email: "fin@mdca.test", Roles: []string{"finance"}},
	}}
	f.router = gin.New()
	NewSettingsHandler(auth, svc).Routes(f.router.Group("/api/v1"))
	return f
}

func (f *settingsFixture) do(method, path, token, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	f.router.ServeHTTP(rec, req)
	return rec
}

const validPut = `{"host":"smtp.example.com","port":587,"security":"starttls","username":"mailer","password":"s3cret","from_email":"no-reply@mdca.test","from_name":"MDCA"}`

func TestSettingsRequireAdmin(t *testing.T) {
	f := newSettingsFixture(t)
	routes := []struct{ method, path, body string }{
		{http.MethodGet, "/api/v1/settings/smtp", ""},
		{http.MethodPut, "/api/v1/settings/smtp", validPut},
		{http.MethodPost, "/api/v1/settings/smtp/test", ""},
	}
	for _, r := range routes {
		if rec := f.do(r.method, r.path, "", r.body); rec.Code != http.StatusUnauthorized {
			t.Errorf("%s %s without token: got %d", r.method, r.path, rec.Code)
		}
		if rec := f.do(r.method, r.path, "bogus", r.body); rec.Code != http.StatusUnauthorized {
			t.Errorf("%s %s with invalid token: got %d", r.method, r.path, rec.Code)
		}
		if rec := f.do(r.method, r.path, "finance", r.body); rec.Code != http.StatusForbidden {
			t.Errorf("%s %s as non-admin: got %d", r.method, r.path, rec.Code)
		}
	}
	if f.store.row != nil || len(f.sender.sent) != 0 {
		t.Fatal("unauthorized calls must not change anything")
	}
}

func TestSettingsGetUnconfigured(t *testing.T) {
	f := newSettingsFixture(t)
	rec := f.do(http.MethodGet, "/api/v1/settings/smtp", "admin", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d: %s", rec.Code, rec.Body)
	}
	want := `{"configured":false,"host":"","port":0,"security":"starttls","username":"","from_email":"","from_name":"","password_set":false,"updated_at":null}`
	if rec.Body.String() != want {
		t.Fatalf("got %s\nwant %s", rec.Body, want)
	}
}

func TestSettingsPutAndGet(t *testing.T) {
	f := newSettingsFixture(t)
	rec := f.do(http.MethodPut, "/api/v1/settings/smtp", "admin", validPut)
	if rec.Code != http.StatusOK {
		t.Fatalf("put: got %d: %s", rec.Code, rec.Body)
	}
	want := `{"configured":true,"host":"smtp.example.com","port":587,"security":"starttls","username":"mailer","from_email":"no-reply@mdca.test","from_name":"MDCA","password_set":true,"updated_at":"2026-11-26T12:00:00Z"}`
	if rec.Body.String() != want {
		t.Fatalf("put body: got %s\nwant %s", rec.Body, want)
	}
	if strings.Contains(rec.Body.String(), "s3cret") {
		t.Fatal("password leaked in PUT response")
	}

	stored := f.store.row
	if stored == nil || stored.PasswordEncrypted == "" || strings.Contains(stored.PasswordEncrypted, "s3cret") {
		t.Fatalf("password must be stored encrypted: %+v", stored)
	}
	if stored.UpdatedBy == nil || *stored.UpdatedBy != 1 {
		t.Errorf("updated_by not recorded: %+v", stored.UpdatedBy)
	}
	if plain, _ := f.cipher.Decrypt(stored.PasswordEncrypted); plain != "s3cret" {
		t.Errorf("decrypted password = %q", plain)
	}

	rec = f.do(http.MethodGet, "/api/v1/settings/smtp", "admin", "")
	if rec.Code != http.StatusOK || rec.Body.String() != want {
		t.Fatalf("get: got %d %s", rec.Code, rec.Body)
	}
	if strings.Contains(rec.Body.String(), "s3cret") || strings.Contains(rec.Body.String(), stored.PasswordEncrypted) {
		t.Fatal("password leaked in GET response")
	}

	// Blank password keeps the stored one.
	before := stored.PasswordEncrypted
	rec = f.do(http.MethodPut, "/api/v1/settings/smtp", "admin",
		`{"host":"smtp2.example.com","port":465,"security":"TLS","username":"mailer","password":"","from_email":"no-reply@mdca.test","from_name":"MDCA"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("second put: got %d: %s", rec.Code, rec.Body)
	}
	var view SettingsView
	_ = json.Unmarshal(rec.Body.Bytes(), &view)
	if !view.PasswordSet || view.Security != "tls" || view.Port != 465 || view.Host != "smtp2.example.com" {
		t.Fatalf("unexpected view: %+v", view)
	}
	if f.store.row.PasswordEncrypted != before {
		t.Fatal("blank password must keep the stored password")
	}
}

func TestSettingsValidation(t *testing.T) {
	f := newSettingsFixture(t)
	cases := map[string]string{
		"bad json":      `{`,
		"missing host":  `{"host":" ","port":587,"security":"starttls","from_email":"a@b.com"}`,
		"port zero":     `{"host":"smtp.x","port":0,"security":"starttls","from_email":"a@b.com"}`,
		"port too big":  `{"host":"smtp.x","port":70000,"security":"starttls","from_email":"a@b.com"}`,
		"bad security":  `{"host":"smtp.x","port":587,"security":"ssl","from_email":"a@b.com"}`,
		"bad from":      `{"host":"smtp.x","port":587,"security":"starttls","from_email":"not-an-email"}`,
		"missing from":  `{"host":"smtp.x","port":587,"security":"starttls"}`,
		"named from":    `{"host":"smtp.x","port":587,"security":"starttls","from_email":"Eve <a@b.com>"}`,
		"crlf in name":  `{"host":"smtp.x","port":587,"security":"starttls","from_email":"a@b.com","from_name":"MDCA\r\nBcc: x@y.z"}`,
		"crlf in host":  `{"host":"smtp.x\nfoo","port":587,"security":"starttls","from_email":"a@b.com"}`,
		"crlf in user":  `{"host":"smtp.x","port":587,"security":"starttls","from_email":"a@b.com","username":"a\r\nb"}`,
		"crlf in email": `{"host":"smtp.x","port":587,"security":"starttls","from_email":"a@b.com\r\nBcc: x@y.z"}`,
		"crlf in pass":  `{"host":"smtp.x","port":587,"security":"starttls","from_email":"a@b.com","password":"p\r\nRSET"}`,
		"host w/ space": `{"host":"smtp.x foo","port":587,"security":"starttls","from_email":"a@b.com"}`,
		"host w/ path":  `{"host":"smtp.x/a","port":587,"security":"starttls","from_email":"a@b.com"}`,
	}
	for name, body := range cases {
		rec := f.do(http.MethodPut, "/api/v1/settings/smtp", "admin", body)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("%s: got %d: %s", name, rec.Code, rec.Body)
			continue
		}
		var resp apperr.Response
		if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil || resp.Error == "" {
			t.Errorf("%s: expected error body, got %s", name, rec.Body)
		}
	}
	if f.store.row != nil {
		t.Fatal("invalid settings must not be stored")
	}
}

func TestSettingsSendTest(t *testing.T) {
	f := newSettingsFixture(t)

	rec := f.do(http.MethodPost, "/api/v1/settings/smtp/test", "admin", "")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("unconfigured: got %d %s", rec.Code, rec.Body)
	}

	if rec := f.do(http.MethodPut, "/api/v1/settings/smtp", "admin", validPut); rec.Code != http.StatusOK {
		t.Fatalf("put: %d", rec.Code)
	}
	rec = f.do(http.MethodPost, "/api/v1/settings/smtp/test", "admin", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("test: got %d %s", rec.Code, rec.Body)
	}
	if rec.Body.String() != `{"message":"E-mail de teste enviado para admin@mdca.test."}` {
		t.Fatalf("unexpected body %s", rec.Body)
	}
	if len(f.sender.sent) != 1 || f.sender.sent[0].To != "admin@mdca.test" {
		t.Fatalf("unexpected sent: %+v", f.sender.sent)
	}
	if st := f.sender.settings[0]; st.Password != "s3cret" || st.Host != "smtp.example.com" || st.Security != "starttls" {
		t.Fatalf("sender must receive decrypted settings: %+v", st)
	}

	f.sender.err = errors.New("535 authentication failed")
	rec = f.do(http.MethodPost, "/api/v1/settings/smtp/test", "admin", "")
	if rec.Code != http.StatusBadGateway {
		t.Fatalf("smtp failure: got %d", rec.Code)
	}
	if rec.Body.String() != `{"error":"Falha ao enviar e-mail: 535 authentication failed"}` {
		t.Fatalf("unexpected body %s", rec.Body)
	}
}

func TestMailerRequiresSettingsOnlyForSMTP(t *testing.T) {
	cipher, _ := NewCipher("", "x")
	sender := &recordingSender{}
	svc := NewSettingsService(&fakeSettingsStore{}, cipher, sender)
	msg := Message{To: "a@example.com", Subject: "Oi", Text: "x"}

	if err := NewMailer(svc, sender, true).Send(context.Background(), msg); !errors.Is(err, ErrNotConfigured) {
		t.Fatalf("smtp driver without settings: got %v", err)
	}
	if err := NewMailer(svc, sender, false).Send(context.Background(), msg); err != nil {
		t.Fatalf("log driver without settings: got %v", err)
	}
	if len(sender.sent) != 1 {
		t.Fatalf("expected 1 message, got %d", len(sender.sent))
	}
}

// A stored password encrypted with another key (SMTP_ENCRYPTION_KEY changed)
// fails loudly: nothing is sent with an empty password and the error text
// does not reach the client.
func TestSettingsWrongEncryptionKey(t *testing.T) {
	oldCipher, _ := NewCipher("old-key", "test_secret")
	enc, err := oldCipher.Encrypt("s3cret")
	if err != nil {
		t.Fatal(err)
	}
	store := &fakeSettingsStore{row: &StoredSettings{
		ID: 1, Host: "smtp.example.com", Port: 587, Security: SecurityStartTLS,
		Username: "mailer", PasswordEncrypted: enc, FromEmail: "no-reply@mdca.test",
	}}
	newCipher, _ := NewCipher("new-key", "test_secret")
	sender := &recordingSender{}
	svc := NewSettingsService(store, newCipher, sender)

	if _, _, err := svc.Load(context.Background()); err == nil {
		t.Fatal("Load must fail with the wrong key")
	}
	if err := NewMailer(svc, sender, true).Send(context.Background(), Message{To: "a@example.com", Subject: "Oi", Text: "x"}); err == nil {
		t.Fatal("Mailer must fail with the wrong key")
	}
	if len(sender.sent) != 0 {
		t.Fatal("nothing may be sent with an undecryptable password")
	}

	gin.SetMode(gin.TestMode)
	router := gin.New()
	auth := fakeAuth{users: map[string]user.DTO{"admin": {ID: 1, Email: "admin@mdca.test", Roles: []string{"admin"}}}}
	NewSettingsHandler(auth, svc).Routes(router.Group("/api/v1"))
	req := httptest.NewRequest(http.MethodPost, "/api/v1/settings/smtp/test", nil)
	req.Header.Set("Authorization", "Bearer admin")
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusInternalServerError || rec.Body.String() != `{"error":"Erro interno do servidor."}` {
		t.Fatalf("test e-mail with the wrong key: %d %s", rec.Code, rec.Body)
	}

	// GET still works (it never decrypts) and saving a new password recovers.
	req = httptest.NewRequest(http.MethodGet, "/api/v1/settings/smtp", nil)
	req.Header.Set("Authorization", "Bearer admin")
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("get: %d %s", rec.Code, rec.Body)
	}
	if _, err := svc.Update(context.Background(), 1, UpdateSettingsRequest{
		Host: "smtp.example.com", Port: 587, Security: "starttls", Username: "mailer", Password: "novo", FromEmail: "no-reply@mdca.test",
	}); err != nil {
		t.Fatal(err)
	}
	if st, ok, err := svc.Load(context.Background()); err != nil || !ok || st.Password != "novo" {
		t.Fatalf("after re-saving: %+v %v %v", st, ok, err)
	}
}

func TestCipherRejectsTampering(t *testing.T) {
	c, _ := NewCipher("k", "")
	enc, _ := c.Encrypt("app-password")
	raw, _ := base64.StdEncoding.DecodeString(enc)
	raw[len(raw)-1] ^= 1
	if _, err := c.Decrypt(base64.StdEncoding.EncodeToString(raw)); err == nil {
		t.Error("tampered ciphertext must not decrypt")
	}
	if _, err := c.Decrypt(base64.StdEncoding.EncodeToString([]byte("short"))); err == nil {
		t.Error("ciphertext shorter than the nonce must fail")
	}
	if p, err := c.Decrypt(""); err != nil || p != "" {
		t.Errorf("empty stays empty: %q %v", p, err)
	}
	// The explicit key and the JWT-derived key are different keys.
	derived, _ := NewCipher("", "k")
	if _, err := derived.Decrypt(enc); err == nil {
		t.Error("JWT-derived key must differ from the explicit key")
	}
}

type failingSettingsStore struct{}

func (failingSettingsStore) Get(context.Context) (*StoredSettings, error) {
	return nil, errors.New("db: connection refused")
}

func (failingSettingsStore) Save(context.Context, *StoredSettings) error {
	return errors.New("db: connection refused")
}

func TestSettingsStoreErrorsAre500(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cipher, _ := NewCipher("", "x")
	router := gin.New()
	auth := fakeAuth{users: map[string]user.DTO{"admin": {ID: 1, Email: "admin@mdca.test", Roles: []string{"admin"}}}}
	NewSettingsHandler(auth, NewSettingsService(failingSettingsStore{}, cipher, &recordingSender{})).Routes(router.Group("/api/v1"))
	for _, r := range []struct{ method, path, body string }{
		{http.MethodGet, "/api/v1/settings/smtp", ""},
		{http.MethodPut, "/api/v1/settings/smtp", validPut},
		{http.MethodPost, "/api/v1/settings/smtp/test", ""},
	} {
		req := httptest.NewRequest(r.method, r.path, strings.NewReader(r.body))
		req.Header.Set("Authorization", "Bearer admin")
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != http.StatusInternalServerError || strings.Contains(rec.Body.String(), "connection refused") {
			t.Errorf("%s %s: %d %s", r.method, r.path, rec.Code, rec.Body)
		}
	}
}
