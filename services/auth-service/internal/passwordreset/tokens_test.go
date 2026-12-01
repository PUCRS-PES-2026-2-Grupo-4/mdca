package passwordreset

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/auth"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/mail"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"golang.org/x/crypto/bcrypt"
)

// The rest of user.Repository, so fakeUsers can back a real auth.Service.

func (f *fakeUsers) GetByEmail(_ context.Context, email string) (*user.User, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, u := range f.byID {
		if u.Email == email {
			cp := *u
			return &cp, nil
		}
	}
	return nil, nil
}

func (f *fakeUsers) GetByUsernameOrEmail(context.Context, string, string) (*user.User, error) {
	return nil, nil
}

func (f *fakeUsers) Create(context.Context, *user.User) error { return nil }

func (f *fakeUsers) ListAll(context.Context, int, int) ([]user.User, error) { return nil, nil }

func (f *fakeUsers) CountAll(context.Context) (int, error) { return 0, nil }

func (f *fakeUsers) Update(_ context.Context, u *user.User) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.wholeRow++
	cp := *f.byID[u.ID]
	hash := cp.PasswordHash // Update never writes password_hash
	cp = *u
	cp.PasswordHash = hash
	f.byID[u.ID] = &cp
	return nil
}

// StoreRefreshToken mirrors the conditioned UPDATE: it matches only while the
// stored hash is still passwordHash.
func (f *fakeUsers) StoreRefreshToken(_ context.Context, id int64, passwordHash, token string) (bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	u, ok := f.byID[id]
	if !ok || u.PasswordHash != passwordHash {
		return false, nil
	}
	u.RefreshToken = &token
	return true, nil
}

func (f *fakeUsers) ClearRefreshToken(_ context.Context, id int64) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if u, ok := f.byID[id]; ok {
		u.RefreshToken = nil
	}
	return nil
}

func (f *fakeUsers) RevokeRefreshToken(_ context.Context, id int64, token string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if u, ok := f.byID[id]; ok && u.RefreshToken != nil && *u.RefreshToken == token {
		u.RefreshToken = nil
	}
	return nil
}

func (f *fakeUsers) AddRole(context.Context, int64, string) (*user.User, error) { return nil, nil }

func (f *fakeUsers) SetStatus(context.Context, int64, string) (*user.User, error) { return nil, nil }

func (f *fakeUsers) ReplacePassword(context.Context, int64, string, bool) (*user.User, error) {
	return nil, nil
}

var _ user.Repository = (*fakeUsers)(nil)

// withAuth mounts the real auth routes (same JWT secret) next to the password
// reset routes, as the production router does, and logs João in.
func withAuth(t *testing.T, f *fixture) auth.TokenPair {
	t.Helper()
	hash, err := bcrypt.GenerateFromPassword([]byte("senha-antiga"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	f.users.byID[1].PasswordHash = string(hash)
	svc := auth.NewService(f.users, testSecret, 900, 86400)
	auth.NewHandler(svc).Routes(f.router.Group("/api/v1"))
	pair, err := svc.Login(context.Background(), "Joao@Example.com", "senha-antiga")
	if err != nil {
		t.Fatal(err)
	}
	return pair
}

func (f *fixture) doAuth(method, path, bearer, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	rec := httptest.NewRecorder()
	f.router.ServeHTTP(rec, req)
	return rec
}

func tokenBody(token string) string {
	b, _ := json.Marshal(auth.TokenRequest{RefreshToken: token})
	return string(b)
}

// Session tokens (access/refresh) issued with the same secret are never
// accepted as reset tokens.
func TestConfirmRejectsSessionTokens(t *testing.T) {
	f := newFixture(t)
	pair := withAuth(t, f)
	f.resetToken() // a reset is pending for the user

	for name, token := range map[string]string{"access": pair.AccessToken, "refresh": pair.RefreshToken} {
		rec := f.confirm(token, "nova-senha")
		if rec.Code != http.StatusBadRequest || errorOf(t, rec) != MsgInvalidToken {
			t.Errorf("%s token: %d %s", name, rec.Code, rec.Body)
		}
	}
	if len(f.users.updated) != 0 {
		t.Fatalf("no password may change, updates: %d", len(f.users.updated))
	}
}

// A reset token is not a session token on any auth endpoint.
func TestResetTokenRejectedBySessionEndpoints(t *testing.T) {
	f := newFixture(t)
	pair := withAuth(t, f)
	reset := f.resetToken()

	if rec := f.doAuth(http.MethodGet, "/api/v1/me", reset, ""); rec.Code != http.StatusUnauthorized {
		t.Errorf("/me: %d %s", rec.Code, rec.Body)
	}
	if rec := f.doAuth(http.MethodPost, "/api/v1/refresh", "", tokenBody(reset)); rec.Code != http.StatusUnauthorized {
		t.Errorf("/refresh: %d %s", rec.Code, rec.Body)
	}
	if rec := f.doAuth(http.MethodPost, "/api/v1/logout", "", tokenBody(reset)); rec.Code != http.StatusUnauthorized {
		t.Errorf("/logout: %d %s", rec.Code, rec.Body)
	}
	// The session is intact and the reset token still works for its purpose.
	if rec := f.doAuth(http.MethodGet, "/api/v1/me", pair.AccessToken, ""); rec.Code != http.StatusOK {
		t.Fatalf("/me with the access token: %d %s", rec.Code, rec.Body)
	}
	if rec := f.doAuth(http.MethodPost, "/api/v1/refresh", "", tokenBody(pair.RefreshToken)); rec.Code != http.StatusOK {
		t.Fatalf("session was ended by a reset token: %d %s", rec.Code, rec.Body)
	}
	if rec := f.confirm(reset, "nova-senha"); rec.Code != http.StatusOK {
		t.Fatalf("confirm: %d %s", rec.Code, rec.Body)
	}
}

// After the reset the old refresh token is revoked and only the new password
// logs in.
func TestConfirmEndsSessionsEndToEnd(t *testing.T) {
	f := newFixture(t)
	pair := withAuth(t, f)
	if rec := f.confirm(f.resetToken(), "nova-senha"); rec.Code != http.StatusOK {
		t.Fatalf("confirm: %d %s", rec.Code, rec.Body)
	}
	if rec := f.doAuth(http.MethodPost, "/api/v1/refresh", "", tokenBody(pair.RefreshToken)); rec.Code != http.StatusUnauthorized {
		t.Fatalf("old refresh token after reset: %d %s", rec.Code, rec.Body)
	}
	login := func(password string) int {
		b, _ := json.Marshal(auth.LoginRequest{Email: "Joao@Example.com", Password: password})
		return f.doAuth(http.MethodPost, "/api/v1/login", "", string(b)).Code
	}
	if code := login("senha-antiga"); code != http.StatusUnauthorized {
		t.Errorf("old password: %d", code)
	}
	if code := login("nova-senha"); code != http.StatusOK {
		t.Errorf("new password: %d", code)
	}
}

type memSettingsStore struct{ row *mail.StoredSettings }

func (s *memSettingsStore) Get(context.Context) (*mail.StoredSettings, error) { return s.row, nil }

func (s *memSettingsStore) Save(_ context.Context, row *mail.StoredSettings) error {
	cp := *row
	s.row = &cp
	return nil
}

type nopSender struct{}

func (nopSender) Send(context.Context, mail.Settings, mail.Message) error { return nil }

// The SMTP settings routes, wired to the real auth.Service as in production,
// accept only an admin's access token.
func TestSMTPSettingsAcceptOnlyAdminAccessToken(t *testing.T) {
	f := newFixture(t)
	hash, _ := bcrypt.GenerateFromPassword([]byte("senha-admin"), bcrypt.MinCost)
	f.users.add(&user.User{ID: 9, Username: "admin", Email: "admin@example.com", PasswordHash: string(hash), Roles: []string{"admin"}, Status: "active"})
	finance := withAuth(t, f) // João (finance)
	authSvc := auth.NewService(f.users, testSecret, 900, 86400)
	admin, err := authSvc.Login(context.Background(), "admin@example.com", "senha-admin")
	if err != nil {
		t.Fatal(err)
	}
	reset := f.resetToken()

	cipher, _ := mail.NewCipher("", testSecret)
	store := &memSettingsStore{}
	settings := mail.NewSettingsService(store, cipher, nopSender{})
	mail.NewSettingsHandler(authSvc, settings).Routes(f.router.Group("/api/v1"))

	const put = `{"host":"smtp.example.com","port":587,"security":"starttls","from_email":"no-reply@example.com"}`
	routes := []struct{ method, path, body string }{
		{http.MethodGet, "/api/v1/settings/smtp", ""},
		{http.MethodPut, "/api/v1/settings/smtp", put},
		{http.MethodPost, "/api/v1/settings/smtp/test", ""},
	}
	denied := map[string]struct {
		token string
		code  int
	}{
		"admin refresh token":   {admin.RefreshToken, http.StatusUnauthorized},
		"reset token":           {reset, http.StatusUnauthorized},
		"non-admin access":      {finance.AccessToken, http.StatusForbidden},
		"non-admin refresh":     {finance.RefreshToken, http.StatusUnauthorized},
		"no token":              {"", http.StatusUnauthorized},
		"admin token, tampered": {admin.AccessToken[:len(admin.AccessToken)-2] + "xx", http.StatusUnauthorized},
	}
	for _, r := range routes {
		for name, d := range denied {
			if rec := f.doAuth(r.method, r.path, d.token, r.body); rec.Code != d.code {
				t.Errorf("%s %s with %s: got %d, want %d", r.method, r.path, name, rec.Code, d.code)
			}
		}
	}
	if store.row != nil {
		t.Fatal("denied calls must not save settings")
	}
	for _, r := range routes {
		if rec := f.doAuth(r.method, r.path, admin.AccessToken, r.body); rec.Code != http.StatusOK {
			t.Errorf("%s %s as admin: %d %s", r.method, r.path, rec.Code, rec.Body)
		}
	}
}
