package auth

import (
	"context"
	"encoding/base64"
	"errors"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/uptrace/bun"
	"golang.org/x/crypto/bcrypt"
)

func hashPassword(t *testing.T, password string) string {
	t.Helper()
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		t.Fatal(err)
	}
	return string(hash)
}

type mockRepo struct {
	getByID              func(ctx context.Context, id int64) (*user.User, error)
	getByEmail           func(ctx context.Context, email string) (*user.User, error)
	getByUsernameOrEmail func(ctx context.Context, username, email string) (*user.User, error)
	create               func(ctx context.Context, u *user.User) error
	update               func(ctx context.Context, u *user.User) error
	listAll              func(ctx context.Context, limit, offset int) ([]user.User, error)
	countAll             func(ctx context.Context) (int, error)
	storeRefreshToken    func(ctx context.Context, id int64, passwordHash, token string) (bool, error)
	clearRefreshToken    func(ctx context.Context, id int64) error
	revokeRefreshToken   func(ctx context.Context, id int64, token string) error
	setPassword          func(ctx context.Context, db bun.IDB, id int64, passwordHash string) (bool, error)
	addRole              func(ctx context.Context, id int64, role string) (*user.User, error)
	setStatus            func(ctx context.Context, id int64, status string) (*user.User, error)
	replacePassword      func(ctx context.Context, id int64, passwordHash string, endSession bool) (*user.User, error)

	updatedUsers  []*user.User
	storedTokens  []storedToken
	clearedTokens []int64
	revokedTokens []revokedToken
	targeted      []string // targeted writes, e.g. "status:1=banned"
	passwords     []replacedPassword
}

type replacedPassword struct {
	id           int64
	passwordHash string
	endSession   bool
}

type storedToken struct {
	id           int64
	passwordHash string
	token        string
}

type revokedToken struct {
	id    int64
	token string
}

var _ user.Repository = (*mockRepo)(nil)

func (m *mockRepo) GetByID(ctx context.Context, id int64) (*user.User, error) {
	return m.getByID(ctx, id)
}

func (m *mockRepo) GetByEmail(ctx context.Context, email string) (*user.User, error) {
	return m.getByEmail(ctx, email)
}

func (m *mockRepo) GetByEmailInsensitive(ctx context.Context, email string) (*user.User, error) {
	return m.getByEmail(ctx, email)
}

func (m *mockRepo) GetByUsernameOrEmail(ctx context.Context, username, email string) (*user.User, error) {
	return m.getByUsernameOrEmail(ctx, username, email)
}

func (m *mockRepo) Create(ctx context.Context, u *user.User) error {
	return m.create(ctx, u)
}

func (m *mockRepo) Update(ctx context.Context, u *user.User) error {
	return m.update(ctx, u)
}

func (m *mockRepo) StoreRefreshToken(ctx context.Context, id int64, passwordHash, token string) (bool, error) {
	return m.storeRefreshToken(ctx, id, passwordHash, token)
}

func (m *mockRepo) ClearRefreshToken(ctx context.Context, id int64) error {
	return m.clearRefreshToken(ctx, id)
}

func (m *mockRepo) RevokeRefreshToken(ctx context.Context, id int64, token string) error {
	return m.revokeRefreshToken(ctx, id, token)
}

func (m *mockRepo) SetPassword(ctx context.Context, db bun.IDB, id int64, passwordHash string) (bool, error) {
	return m.setPassword(ctx, db, id, passwordHash)
}

func (m *mockRepo) AddRole(ctx context.Context, id int64, role string) (*user.User, error) {
	return m.addRole(ctx, id, role)
}

func (m *mockRepo) SetStatus(ctx context.Context, id int64, status string) (*user.User, error) {
	return m.setStatus(ctx, id, status)
}

func (m *mockRepo) ReplacePassword(ctx context.Context, id int64, passwordHash string, endSession bool) (*user.User, error) {
	return m.replacePassword(ctx, id, passwordHash, endSession)
}

func (m *mockRepo) ListAll(ctx context.Context, limit, offset int) ([]user.User, error) {
	return m.listAll(ctx, limit, offset)
}

func (m *mockRepo) CountAll(ctx context.Context) (int, error) {
	return m.countAll(ctx)
}

func newMockRepo() *mockRepo {
	m := &mockRepo{}
	m.getByID = func(context.Context, int64) (*user.User, error) { return nil, nil }
	m.getByEmail = func(context.Context, string) (*user.User, error) { return nil, nil }
	m.getByUsernameOrEmail = func(context.Context, string, string) (*user.User, error) { return nil, nil }
	m.create = func(context.Context, *user.User) error { return nil }
	m.update = func(_ context.Context, u *user.User) error {
		m.updatedUsers = append(m.updatedUsers, u)
		return nil
	}
	m.listAll = func(context.Context, int, int) ([]user.User, error) { return nil, nil }
	m.countAll = func(context.Context) (int, error) { return 0, nil }
	m.storeRefreshToken = func(_ context.Context, id int64, passwordHash, token string) (bool, error) {
		m.storedTokens = append(m.storedTokens, storedToken{id: id, passwordHash: passwordHash, token: token})
		return true, nil
	}
	m.clearRefreshToken = func(_ context.Context, id int64) error {
		m.clearedTokens = append(m.clearedTokens, id)
		return nil
	}
	m.revokeRefreshToken = func(_ context.Context, id int64, token string) error {
		m.revokedTokens = append(m.revokedTokens, revokedToken{id: id, token: token})
		return nil
	}
	m.setPassword = func(context.Context, bun.IDB, int64, string) (bool, error) {
		return false, errors.New("unexpected SetPassword")
	}
	// AddRole and SetStatus apply the change to a copy of what getByID
	// returns, like the single-column UPDATE ... RETURNING does.
	m.addRole = func(ctx context.Context, id int64, role string) (*user.User, error) {
		m.targeted = append(m.targeted, "role:"+strconv.FormatInt(id, 10)+"="+role)
		u, err := m.getByID(ctx, id)
		if u == nil || err != nil {
			return nil, err
		}
		cp := *u
		if !user.HasRole(cp.Roles, role) {
			cp.Roles = append(append([]string(nil), cp.Roles...), role)
		}
		return &cp, nil
	}
	m.setStatus = func(ctx context.Context, id int64, status string) (*user.User, error) {
		m.targeted = append(m.targeted, "status:"+strconv.FormatInt(id, 10)+"="+status)
		u, err := m.getByID(ctx, id)
		if u == nil || err != nil {
			return nil, err
		}
		cp := *u
		cp.Status = status
		return &cp, nil
	}
	m.replacePassword = func(ctx context.Context, id int64, passwordHash string, endSession bool) (*user.User, error) {
		m.passwords = append(m.passwords, replacedPassword{id: id, passwordHash: passwordHash, endSession: endSession})
		u, err := m.getByID(ctx, id)
		if u == nil || err != nil {
			return nil, err
		}
		cp := *u
		cp.PasswordHash = passwordHash
		if endSession {
			cp.RefreshToken = nil
		}
		return &cp, nil
	}
	return m
}

func userWithPassword(t *testing.T, id int64, username, email, password string, roles []string, status string) *user.User {
	t.Helper()
	return &user.User{
		ID:           id,
		Username:     username,
		Email:        email,
		PasswordHash: hashPassword(t, password),
		Roles:        roles,
		Status:       status,
	}
}

// adminHeader makes the mock repo know an admin with id 99 (falling back to the
// previous getByID for other ids) and returns that admin's Authorization header.
func adminHeader(t *testing.T, m *mockRepo, svc *Service) string {
	t.Helper()
	admin := &user.User{ID: 99, Roles: []string{"admin"}, Status: "active"}
	previous := m.getByID
	m.getByID = func(ctx context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return previous(ctx, id)
	}
	return svc.accessHeader(t, admin.ID)
}

func newTestService(m *mockRepo) *Service {
	return NewService(m, "test_secret", 900, 86400)
}

func (s *Service) token(t *testing.T, sub int64, tokenType string, expires time.Duration) string {
	t.Helper()
	raw, err := s.createToken(strconv.FormatInt(sub, 10), tokenType, expires)
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

func (s *Service) accessHeader(t *testing.T, sub int64) string {
	t.Helper()
	return "Bearer " + s.token(t, sub, tokenTypeAccess, s.accessExpires)
}

func assertKind(t *testing.T, err error, kind ErrorKind) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected error of kind %s, got nil", kind)
	}
	if got := kindOf(err); got != kind {
		t.Fatalf("expected error kind %s, got %s (%v)", kind, got, err)
	}
}

func TestLoginSuccess(t *testing.T) {
	m := newMockRepo()
	password := "password123"
	u := userWithPassword(t, 1, "johndoe", "john@example.com", password, []string{"finance"}, "active")
	m.getByEmail = func(_ context.Context, email string) (*user.User, error) {
		if email != u.Email {
			return nil, nil
		}
		return u, nil
	}

	svc := newTestService(m)
	pair, err := svc.Login(context.Background(), u.Email, password)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if pair.AccessToken == "" || pair.RefreshToken == "" {
		t.Fatal("expected access and refresh tokens")
	}
	// Only the refresh token is written, conditioned on the hash the password
	// was checked against; the whole row (password_hash, status) is not.
	if len(m.storedTokens) != 1 || m.storedTokens[0] != (storedToken{id: 1, passwordHash: u.PasswordHash, token: pair.RefreshToken}) {
		t.Errorf("unexpected refresh token writes: %+v", m.storedTokens)
	}
	if len(m.updatedUsers) != 0 {
		t.Error("login must not rewrite the whole user row")
	}

	access, err := svc.decodeToken(pair.AccessToken)
	if err != nil {
		t.Fatalf("unexpected error decoding access token: %v", err)
	}
	if access.Sub != "1" || access.Type != tokenTypeAccess {
		t.Errorf("unexpected access token payload: %+v", access)
	}
	refresh, err := svc.decodeToken(pair.RefreshToken)
	if err != nil {
		t.Fatalf("unexpected error decoding refresh token: %v", err)
	}
	if refresh.Sub != "1" || refresh.Type != tokenTypeRefresh {
		t.Errorf("unexpected refresh token payload: %+v", refresh)
	}
}

// A ban issued while the password was being checked wins: the targeted write
// (WHERE status = 'active') matches no row, the login is refused as inactive
// and the ban is not overwritten by the stale copy read before bcrypt.
func TestLoginBannedDuringPasswordCheck(t *testing.T) {
	m := newMockRepo()
	password := "password123"
	u := userWithPassword(t, 1, "johndoe", "john@example.com", password, []string{"finance"}, "active")
	m.getByEmail = func(context.Context, string) (*user.User, error) { cp := *u; return &cp, nil }
	m.storeRefreshToken = func(context.Context, int64, string, string) (bool, error) {
		u.Status = "banned" // the admin's ban, committed during bcrypt
		return false, nil
	}
	m.getByID = func(context.Context, int64) (*user.User, error) { cp := *u; return &cp, nil }

	pair, err := newTestService(m).Login(context.Background(), u.Email, password)
	assertKind(t, err, KindAuthentication)
	if err.Error() != "Usuário inativo ou bloqueado." {
		t.Errorf("unexpected message: %q", err.Error())
	}
	if pair != (TokenPair{}) {
		t.Errorf("expected no tokens, got %+v", pair)
	}
	if len(m.updatedUsers) != 0 || u.Status != "banned" {
		t.Errorf("the ban must survive the login (status %q, %d whole-row updates)", u.Status, len(m.updatedUsers))
	}
}

// When the targeted write matches no row but the user is still active (the
// password changed or the user is gone), the generic message is kept.
func TestLoginNotStoredForActiveUserIsInvalidCredentials(t *testing.T) {
	for name, current := range map[string]*user.User{
		"user gone":        nil,
		"password changed": {ID: 1, Status: "active"},
	} {
		t.Run(name, func(t *testing.T) {
			m := newMockRepo()
			u := userWithPassword(t, 1, "johndoe", "john@example.com", "password123", []string{"finance"}, "active")
			m.getByEmail = func(context.Context, string) (*user.User, error) { return u, nil }
			m.storeRefreshToken = func(context.Context, int64, string, string) (bool, error) { return false, nil }
			m.getByID = func(context.Context, int64) (*user.User, error) { return current, nil }

			_, err := newTestService(m).Login(context.Background(), u.Email, "password123")
			assertKind(t, err, KindAuthentication)
			if err.Error() != "Credenciais inválidas." {
				t.Errorf("unexpected message: %q", err.Error())
			}
		})
	}
}

// A password reset that commits between the password check and the write of
// the refresh token wins: the targeted write matches no row and the login
// fails instead of opening a session with the old password.
func TestLoginFailsWhenPasswordChangedMeanwhile(t *testing.T) {
	m := newMockRepo()
	password := "password123"
	u := userWithPassword(t, 1, "johndoe", "john@example.com", password, []string{"finance"}, "active")
	m.getByEmail = func(context.Context, string) (*user.User, error) { return u, nil }
	m.storeRefreshToken = func(_ context.Context, _ int64, passwordHash, _ string) (bool, error) {
		return passwordHash == "hash-after-reset", nil
	}

	_, err := newTestService(m).Login(context.Background(), u.Email, password)
	assertKind(t, err, KindAuthentication)
	if err.Error() != "Credenciais inválidas." {
		t.Errorf("unexpected message: %q", err.Error())
	}
	if len(m.updatedUsers) != 0 {
		t.Error("login must not rewrite the whole user row")
	}
}

func TestLoginStoreError(t *testing.T) {
	m := newMockRepo()
	u := userWithPassword(t, 1, "johndoe", "john@example.com", "password123", []string{"finance"}, "active")
	m.getByEmail = func(context.Context, string) (*user.User, error) { return u, nil }
	m.storeRefreshToken = func(context.Context, int64, string, string) (bool, error) {
		return false, errors.New("DB Error")
	}
	_, err := newTestService(m).Login(context.Background(), u.Email, "password123")
	assertKind(t, err, KindInternal)
}

func TestLoginNotStoredReadError(t *testing.T) {
	m := newMockRepo()
	u := userWithPassword(t, 1, "johndoe", "john@example.com", "password123", []string{"finance"}, "active")
	m.getByEmail = func(context.Context, string) (*user.User, error) { return u, nil }
	m.storeRefreshToken = func(context.Context, int64, string, string) (bool, error) { return false, nil }
	m.getByID = func(context.Context, int64) (*user.User, error) { return nil, errors.New("DB Error") }

	_, err := newTestService(m).Login(context.Background(), u.Email, "password123")
	assertKind(t, err, KindInternal)
}

func TestLoginInvalidCredentials(t *testing.T) {
	m := newMockRepo()
	m.getByEmail = func(context.Context, string) (*user.User, error) { return nil, nil }

	_, err := newTestService(m).Login(context.Background(), "john@example.com", "password123")
	assertKind(t, err, KindAuthentication)
	if err.Error() != "Credenciais inválidas." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestLoginWrongPassword(t *testing.T) {
	m := newMockRepo()
	u := userWithPassword(t, 1, "johndoe", "john@example.com", "password123", []string{"finance"}, "active")
	m.getByEmail = func(_ context.Context, email string) (*user.User, error) {
		if email == u.Email {
			return u, nil
		}
		return nil, nil
	}

	_, err := newTestService(m).Login(context.Background(), u.Email, "wrongpassword")
	assertKind(t, err, KindAuthentication)
}

func TestLoginMissingFields(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	if _, err := svc.Login(context.Background(), "", "password123"); err == nil {
		t.Fatal("expected error for missing email")
	} else if err.Error() != "Email e senha são obrigatórios." {
		t.Errorf("unexpected message: %q", err.Error())
	}
	if _, err := svc.Login(context.Background(), "john@example.com", ""); err == nil {
		t.Fatal("expected error for missing password")
	}
}

func TestRefreshSuccess(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	refresh := svc.token(t, 1, tokenTypeRefresh, svc.refreshExpires)
	u := &user.User{ID: 1, Roles: []string{"finance"}, Status: "active"}
	u.RefreshToken = &refresh
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id != u.ID {
			return nil, nil
		}
		return u, nil
	}

	access, err := svc.Refresh(context.Background(), refresh)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	decoded, err := svc.decodeToken(access)
	if err != nil {
		t.Fatalf("unexpected error decoding new access token: %v", err)
	}
	if decoded.Sub != "1" || decoded.Type != tokenTypeAccess {
		t.Errorf("unexpected token payload: %+v", decoded)
	}
}

func TestRefreshInvalidType(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	access := svc.token(t, 1, tokenTypeAccess, svc.accessExpires)

	_, err := svc.Refresh(context.Background(), access)
	assertKind(t, err, KindAuthentication)
	if err.Error() != "Token de refresh inválido." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestRefreshTokenMismatch(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	refresh := svc.token(t, 1, tokenTypeRefresh, svc.refreshExpires)
	u := &user.User{ID: 1, Roles: []string{"finance"}}
	other := "different_token"
	u.RefreshToken = &other
	m.getByID = func(context.Context, int64) (*user.User, error) { return u, nil }

	_, err := svc.Refresh(context.Background(), refresh)
	assertKind(t, err, KindAuthentication)
}

func TestRefreshUserNotFound(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	refresh := svc.token(t, 999, tokenTypeRefresh, svc.refreshExpires)
	m.getByID = func(context.Context, int64) (*user.User, error) { return nil, nil }

	_, err := svc.Refresh(context.Background(), refresh)
	assertKind(t, err, KindAuthentication)
}

func TestRefreshMissingToken(t *testing.T) {
	m := newMockRepo()
	_, err := newTestService(m).Refresh(context.Background(), "")
	assertKind(t, err, KindInvalidInput)
	if err.Error() != "Refresh token é obrigatório." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestLoginRefusesInactiveOrBannedUser(t *testing.T) {
	for _, status := range []string{"inactive", "banned"} {
		t.Run(status, func(t *testing.T) {
			m := newMockRepo()
			password := "password123"
			u := userWithPassword(t, 1, "johndoe", "john@example.com", password, []string{"finance"}, status)
			m.getByEmail = func(context.Context, string) (*user.User, error) { return u, nil }

			pair, err := newTestService(m).Login(context.Background(), u.Email, password)
			assertKind(t, err, KindAuthentication)
			if err.Error() != "Usuário inativo ou bloqueado." {
				t.Errorf("unexpected message: %q", err.Error())
			}
			if pair.AccessToken != "" || pair.RefreshToken != "" {
				t.Errorf("expected no tokens, got %+v", pair)
			}
			if len(m.storedTokens) != 0 || len(m.updatedUsers) != 0 {
				t.Error("expected no refresh token stored for an inactive user")
			}
		})
	}
}

func TestLoginInactiveUserWrongPasswordKeepsGenericMessage(t *testing.T) {
	m := newMockRepo()
	u := userWithPassword(t, 1, "johndoe", "john@example.com", "password123", []string{"finance"}, "banned")
	m.getByEmail = func(context.Context, string) (*user.User, error) { return u, nil }

	_, err := newTestService(m).Login(context.Background(), u.Email, "wrongpassword")
	assertKind(t, err, KindAuthentication)
	if err.Error() != "Credenciais inválidas." {
		t.Errorf("status must not leak without the right password, got %q", err.Error())
	}
}

func TestRefreshRefusesInactiveOrBannedUserAndRevokesToken(t *testing.T) {
	for _, status := range []string{"inactive", "banned"} {
		t.Run(status, func(t *testing.T) {
			m := newMockRepo()
			svc := newTestService(m)
			refresh := svc.token(t, 1, tokenTypeRefresh, svc.refreshExpires)
			u := &user.User{ID: 1, Roles: []string{"finance"}, Status: status}
			u.RefreshToken = &refresh
			m.getByID = func(context.Context, int64) (*user.User, error) { return u, nil }

			access, err := svc.Refresh(context.Background(), refresh)
			assertKind(t, err, KindAuthentication)
			if err.Error() != "Usuário inativo ou bloqueado." {
				t.Errorf("unexpected message: %q", err.Error())
			}
			if access != "" {
				t.Error("expected no access token")
			}
			// Only this refresh token is revoked (a newer login keeps its
			// own) and no other column is written: the revoke carries no
			// status or roles that could undo a reactivation made meanwhile.
			if len(m.revokedTokens) != 1 || m.revokedTokens[0] != (revokedToken{id: 1, token: refresh}) {
				t.Errorf("unexpected revokes: %+v", m.revokedTokens)
			}
			if len(m.updatedUsers) != 0 || len(m.clearedTokens) != 0 || len(m.targeted) != 0 {
				t.Errorf("expected only the conditional revoke, got %d whole-row updates, clears %v, writes %v",
					len(m.updatedUsers), m.clearedTokens, m.targeted)
			}
		})
	}
}

func TestRefreshActiveUserWritesNothing(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	refresh := svc.token(t, 1, tokenTypeRefresh, svc.refreshExpires)
	u := &user.User{ID: 1, Roles: []string{"finance"}, Status: "active", RefreshToken: &refresh}
	m.getByID = func(context.Context, int64) (*user.User, error) { return u, nil }

	if _, err := svc.Refresh(context.Background(), refresh); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(m.updatedUsers) != 0 || len(m.revokedTokens) != 0 || len(m.storedTokens) != 0 {
		t.Error("a successful refresh must not write the user")
	}
}

func TestRefreshInactiveUserRevokeFailure(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	refresh := svc.token(t, 1, tokenTypeRefresh, svc.refreshExpires)
	u := &user.User{ID: 1, Roles: []string{"finance"}, Status: "inactive"}
	u.RefreshToken = &refresh
	m.getByID = func(context.Context, int64) (*user.User, error) { return u, nil }
	m.revokeRefreshToken = func(context.Context, int64, string) error { return errors.New("DB Error") }

	access, err := svc.Refresh(context.Background(), refresh)
	assertKind(t, err, KindInternal)
	if access != "" {
		t.Error("expected no access token")
	}
}

func TestCurrentUserStillReportsInactiveStatus(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	u := &user.User{ID: 1, Username: "johndoe", Roles: []string{"finance"}, Status: "banned"}
	m.getByID = func(context.Context, int64) (*user.User, error) { return u, nil }

	dto, err := svc.CurrentUser(context.Background(), svc.accessHeader(t, 1))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if dto.Status != "banned" {
		t.Errorf("expected /me to report the status, got %q", dto.Status)
	}
}

func TestLogoutSuccess(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	refresh := svc.token(t, 1, tokenTypeRefresh, svc.refreshExpires)
	u := &user.User{ID: 1, Roles: []string{"finance"}}
	u.RefreshToken = &refresh
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id != u.ID {
			return nil, nil
		}
		return u, nil
	}

	if err := svc.Logout(context.Background(), refresh); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(m.clearedTokens) != 1 || m.clearedTokens[0] != 1 {
		t.Errorf("expected the refresh token of user 1 to be cleared, got %v", m.clearedTokens)
	}
	if len(m.updatedUsers) != 0 {
		t.Error("logout must not rewrite the whole user row")
	}
}

func TestLogoutClearError(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	refresh := svc.token(t, 1, tokenTypeRefresh, svc.refreshExpires)
	m.clearRefreshToken = func(context.Context, int64) error { return errors.New("DB Error") }

	assertKind(t, svc.Logout(context.Background(), refresh), KindInternal)
}

func TestLogoutMissingToken(t *testing.T) {
	m := newMockRepo()
	err := newTestService(m).Logout(context.Background(), "")
	assertKind(t, err, KindInvalidInput)
}

func TestRegisterSuccess(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	header := adminHeader(t, m, svc)
	created := &user.User{}
	m.create = func(_ context.Context, u *user.User) error {
		u.ID = 1
		created = u
		return nil
	}

	result, err := svc.Register(context.Background(), RegisterRequest{
		Username: "johndoe",
		Email:    "john@example.com",
		Password: "password123",
		Role:     "finance",
	}, header)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if result.Message != "Usuário registrado com sucesso." {
		t.Errorf("unexpected message: %q", result.Message)
	}
	if result.User.Username != "johndoe" || result.User.Email != "john@example.com" {
		t.Errorf("unexpected user: %+v", result.User)
	}
	if len(created.Roles) != 1 || created.Roles[0] != "finance" {
		t.Errorf("unexpected created roles: %v", created.Roles)
	}
	if created.Status != "active" {
		t.Errorf("expected new user to be active, got %q", created.Status)
	}
	if bcrypt.CompareHashAndPassword([]byte(created.PasswordHash), []byte("password123")) != nil {
		t.Error("expected the password to be stored hashed")
	}
	if created.RefreshToken != nil || len(m.updatedUsers) != 0 {
		t.Error("expected no session to be opened for the new user")
	}
}

func TestRegisterDefaultRole(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	header := adminHeader(t, m, svc)
	created := &user.User{}
	m.create = func(_ context.Context, u *user.User) error {
		created = u
		return nil
	}

	_, err := svc.Register(context.Background(), RegisterRequest{
		Username: "johndoe",
		Email:    "john@example.com",
		Password: "password123",
	}, header)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(created.Roles) != 1 || created.Roles[0] != user.DefaultRole {
		t.Errorf("expected default role %q, got %v", user.DefaultRole, created.Roles)
	}
}

func TestRegisterRoleCaseInsensitive(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	header := adminHeader(t, m, svc)
	created := &user.User{}
	m.create = func(_ context.Context, u *user.User) error {
		created = u
		return nil
	}

	_, err := svc.Register(context.Background(), RegisterRequest{
		Username: "johndoe",
		Email:    "john@example.com",
		Password: "password123",
		Role:     "FINANCE",
	}, header)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(created.Roles) != 1 || created.Roles[0] != "finance" {
		t.Errorf("expected role lowercased to %q, got %v", "finance", created.Roles)
	}
}

func TestRegisterRequiresAuthentication(t *testing.T) {
	for _, header := range []string{"", "Basic abc", "Bearer invalid"} {
		m := newMockRepo()
		created := false
		m.create = func(context.Context, *user.User) error {
			created = true
			return nil
		}

		_, err := newTestService(m).Register(context.Background(), RegisterRequest{
			Username: "johndoe",
			Email:    "john@example.com",
			Password: "password123",
			Role:     "admin",
		}, header)
		assertKind(t, err, KindAuthentication)
		if created {
			t.Errorf("header %q: expected no user to be created", header)
		}
	}
}

func TestRegisterForbiddenForNonAdmin(t *testing.T) {
	for _, role := range []string{"finance", "management"} {
		m := newMockRepo()
		svc := newTestService(m)
		caller := &user.User{ID: 3, Roles: []string{role}, Status: "active"}
		m.getByID = func(_ context.Context, id int64) (*user.User, error) {
			if id == caller.ID {
				return caller, nil
			}
			return nil, nil
		}
		created := false
		m.create = func(context.Context, *user.User) error {
			created = true
			return nil
		}

		_, err := svc.Register(context.Background(), RegisterRequest{
			Username: "johndoe",
			Email:    "john@example.com",
			Password: "password123",
			Role:     "admin",
		}, svc.accessHeader(t, caller.ID))
		assertKind(t, err, KindForbidden)
		if created {
			t.Errorf("role %q: expected no user to be created", role)
		}
	}
}

func TestRegisterConflict(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	header := adminHeader(t, m, svc)
	m.getByUsernameOrEmail = func(context.Context, string, string) (*user.User, error) {
		return &user.User{}, nil
	}

	_, err := svc.Register(context.Background(), RegisterRequest{
		Username: "johndoe",
		Email:    "john@example.com",
		Password: "password123",
	}, header)
	assertKind(t, err, KindConflict)
	if err.Error() != "Username ou email já cadastrado." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestRegisterValidation(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	header := adminHeader(t, m, svc)

	tests := []struct {
		name    string
		req     RegisterRequest
		message string
	}{
		{name: "missing username", req: RegisterRequest{Email: "a@b.com", Password: "password123"}, message: "Username, email e senha são obrigatórios."},
		{name: "missing email", req: RegisterRequest{Username: "johndoe", Password: "password123"}, message: "Username, email e senha são obrigatórios."},
		{name: "missing password", req: RegisterRequest{Username: "johndoe", Email: "a@b.com"}, message: "Username, email e senha são obrigatórios."},
		{name: "short password", req: RegisterRequest{Username: "johndoe", Email: "a@b.com", Password: "123"}, message: "Senha deve ter pelo menos 6 caracteres."},
		{name: "long password", req: RegisterRequest{Username: "johndoe", Email: "a@b.com", Password: strings.Repeat("a", 73)}, message: "Senha deve ter no máximo 72 bytes."},
		{name: "long password in bytes", req: RegisterRequest{Username: "johndoe", Email: "a@b.com", Password: strings.Repeat("é", 37)}, message: "Senha deve ter no máximo 72 bytes."},
		{name: "invalid role", req: RegisterRequest{Username: "johndoe", Email: "a@b.com", Password: "password123", Role: "super-admin"}, message: "Role inválido. Valores permitidos: finance, management, admin"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if _, err := svc.Register(context.Background(), tt.req, header); err == nil {
				t.Fatal("expected error")
			} else if err.Error() != tt.message {
				t.Errorf("expected message %q, got %q", tt.message, err.Error())
			}
		})
	}
}

func TestRegisterCreateFailure(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	header := adminHeader(t, m, svc)
	m.create = func(context.Context, *user.User) error { return errors.New("DB Error") }

	_, err := svc.Register(context.Background(), RegisterRequest{
		Username: "johndoe",
		Email:    "john@example.com",
		Password: "password123",
	}, header)
	assertKind(t, err, KindInternal)
}

func TestCurrentUserSuccess(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	u := userWithPassword(t, 1, "johndoe", "john@example.com", "password123", []string{"finance"}, "active")
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id != u.ID {
			return nil, nil
		}
		return u, nil
	}

	dto, err := svc.CurrentUser(context.Background(), svc.accessHeader(t, 1))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if dto.ID != 1 || dto.Username != "johndoe" {
		t.Errorf("unexpected user: %+v", dto)
	}
}

func TestCurrentUserInvalidHeader(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	for _, header := range []string{"", "NotBearer token", "Bearer "} {
		_, err := svc.CurrentUser(context.Background(), header)
		assertKind(t, err, KindAuthentication)
	}
}

func TestCurrentUserNotFound(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	m.getByID = func(context.Context, int64) (*user.User, error) { return nil, nil }

	_, err := svc.CurrentUser(context.Background(), svc.accessHeader(t, 999))
	assertKind(t, err, KindAuthentication)
	if err.Error() != "Usuário não encontrado." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestCurrentUserInvalidTokenType(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)

	_, err := svc.CurrentUser(context.Background(), "Bearer "+svc.token(t, 1, tokenTypeRefresh, svc.refreshExpires))
	assertKind(t, err, KindAuthentication)
}

func TestListUsersSuccess(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}
	m.listAll = func(context.Context, int, int) ([]user.User, error) {
		return []user.User{{ID: 1, Username: "user1", Roles: []string{"finance"}}}, nil
	}
	m.countAll = func(context.Context) (int, error) { return 1, nil }

	result, err := svc.ListUsers(context.Background(), svc.accessHeader(t, 2), 10, 0)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(result.Users) != 1 || result.Total != 1 || result.Limit != 10 || result.Offset != 0 {
		t.Errorf("unexpected list result: %+v", result)
	}
	if result.Users[0].Username != "user1" {
		t.Errorf("unexpected user: %+v", result.Users[0])
	}
}

func TestListUsersForbidden(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	regular := &user.User{ID: 3, Roles: []string{"finance"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == regular.ID {
			return regular, nil
		}
		return nil, nil
	}

	_, err := svc.ListUsers(context.Background(), svc.accessHeader(t, 3), 10, 0)
	assertKind(t, err, KindForbidden)
	if err.Error() != "Acesso negado. Apenas administradores podem listar usuários." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestGetUserSelf(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	u := userWithPassword(t, 1, "johndoe", "john@example.com", "password123", []string{"finance"}, "active")
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == u.ID {
			return u, nil
		}
		return nil, nil
	}

	dto, err := svc.GetUser(context.Background(), 1, svc.accessHeader(t, 1))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if dto.ID != 1 {
		t.Errorf("unexpected user: %+v", dto)
	}
}

func TestGetUserByAdmin(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	target := userWithPassword(t, 5, "other", "other@example.com", "password123", []string{"finance"}, "active")
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		switch id {
		case admin.ID:
			return admin, nil
		case target.ID:
			return target, nil
		}
		return nil, nil
	}

	dto, err := svc.GetUser(context.Background(), 5, svc.accessHeader(t, 2))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if dto.ID != 5 {
		t.Errorf("unexpected user: %+v", dto)
	}
}

func TestGetUserForbidden(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	regular := &user.User{ID: 3, Roles: []string{"finance"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == regular.ID {
			return regular, nil
		}
		return nil, nil
	}

	_, err := svc.GetUser(context.Background(), 5, svc.accessHeader(t, 3))
	assertKind(t, err, KindForbidden)
}

func TestGetUserNotFound(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	_, err := svc.GetUser(context.Background(), 999, svc.accessHeader(t, 2))
	assertKind(t, err, KindNotFound)
	if err.Error() != "Usuário não encontrado." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestUpdateUserRoleSuccess(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	target := &user.User{ID: 1, Roles: []string{"finance"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		switch id {
		case admin.ID:
			return admin, nil
		case target.ID:
			return target, nil
		}
		return nil, nil
	}

	result, err := svc.UpdateUserRole(context.Background(), 1, "admin", svc.accessHeader(t, 2))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if result.Message != "Role do usuário atualizado com sucesso." {
		t.Errorf("unexpected message: %q", result.Message)
	}
	if !user.HasRole(result.User.Roles, "admin") {
		t.Errorf("expected admin role appended, got %v", result.User.Roles)
	}
	// Only roles is written: a whole-row write would put back the refresh
	// token and status read before the update.
	if len(m.targeted) != 1 || m.targeted[0] != "role:1=admin" || len(m.updatedUsers) != 0 {
		t.Errorf("expected only a targeted role write, got %v / %d whole-row updates", m.targeted, len(m.updatedUsers))
	}
}

// A login that lands between the admin's read and the role write keeps its
// refresh token, and a ban made meanwhile stays: the result is the row after
// the targeted write, not the stale copy.
func TestUpdateUserRoleKeepsConcurrentChanges(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	target := &user.User{ID: 1, Roles: []string{"finance"}, Status: "active"}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		switch id {
		case admin.ID:
			return admin, nil
		case target.ID:
			cp := *target
			return &cp, nil
		}
		return nil, nil
	}
	addRole := m.addRole
	m.addRole = func(ctx context.Context, id int64, role string) (*user.User, error) {
		fresh := "fresh-login-token"
		target.RefreshToken = &fresh // a login committed after the admin's read
		target.Status = "banned"     // and a ban
		return addRole(ctx, id, role)
	}

	result, err := svc.UpdateUserRole(context.Background(), 1, "management", svc.accessHeader(t, 2))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if result.User.Status != "banned" || !user.HasRole(result.User.Roles, "management") {
		t.Errorf("unexpected result: %+v", result.User)
	}
	if len(m.updatedUsers) != 0 || target.RefreshToken == nil || *target.RefreshToken != "fresh-login-token" {
		t.Error("the role change must not touch the refresh token")
	}
}

func TestUpdateUserRoleWriteError(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	target := &user.User{ID: 1, Roles: []string{"finance"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return target, nil
	}
	m.addRole = func(context.Context, int64, string) (*user.User, error) { return nil, errors.New("DB Error") }

	_, err := svc.UpdateUserRole(context.Background(), 1, "admin", svc.accessHeader(t, 2))
	assertKind(t, err, KindInternal)
}

// The user deleted between the read and the targeted write.
func TestUpdateUserRoleGoneBeforeWrite(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	target := &user.User{ID: 1, Roles: []string{"finance"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return target, nil
	}
	m.addRole = func(context.Context, int64, string) (*user.User, error) { return nil, nil }

	_, err := svc.UpdateUserRole(context.Background(), 1, "admin", svc.accessHeader(t, 2))
	assertKind(t, err, KindNotFound)
}

func TestUpdateUserRoleNoDuplicateAppend(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	target := &user.User{ID: 1, Roles: []string{"finance", "admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		switch id {
		case admin.ID:
			return admin, nil
		case target.ID:
			return target, nil
		}
		return nil, nil
	}

	result, err := svc.UpdateUserRole(context.Background(), 1, "admin", svc.accessHeader(t, 2))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(result.User.Roles) != 2 {
		t.Errorf("expected no duplicate role, got %v", result.User.Roles)
	}
	if len(m.updatedUsers) != 0 || len(m.targeted) != 0 {
		t.Error("expected no update when role already present")
	}
}

func TestUpdateUserRoleInvalidRole(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	_, err := svc.UpdateUserRole(context.Background(), 1, "super-admin", svc.accessHeader(t, 2))
	assertKind(t, err, KindInvalidInput)
}

func TestUpdateUserRoleMissingField(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	_, err := svc.UpdateUserRole(context.Background(), 1, " ", svc.accessHeader(t, 2))
	assertKind(t, err, KindInvalidInput)
	if err.Error() != "Campo 'role' é obrigatório." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestUpdateUserRoleForbidden(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	regular := &user.User{ID: 3, Roles: []string{"finance"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == regular.ID {
			return regular, nil
		}
		return nil, nil
	}

	_, err := svc.UpdateUserRole(context.Background(), 1, "admin", svc.accessHeader(t, 3))
	assertKind(t, err, KindForbidden)
}

func TestUpdateUserRoleNotFound(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	_, err := svc.UpdateUserRole(context.Background(), 999, "admin", svc.accessHeader(t, 2))
	assertKind(t, err, KindNotFound)
}

func TestUpdateUserStatusSuccess(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	target := &user.User{ID: 1, Roles: []string{"finance"}, Status: "active"}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		switch id {
		case admin.ID:
			return admin, nil
		case target.ID:
			return target, nil
		}
		return nil, nil
	}

	result, err := svc.UpdateUserStatus(context.Background(), 1, "banned", svc.accessHeader(t, 2))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if result.Message != "Status do usuário atualizado com sucesso." {
		t.Errorf("unexpected message: %q", result.Message)
	}
	if result.User.Status != "banned" {
		t.Errorf("unexpected status: %q", result.User.Status)
	}
	if len(m.targeted) != 1 || m.targeted[0] != "status:1=banned" || len(m.updatedUsers) != 0 {
		t.Errorf("expected only a targeted status write, got %v / %d whole-row updates", m.targeted, len(m.updatedUsers))
	}
}

// A login that lands while the admin changes the status keeps its refresh
// token: only the status column is written (the session then ends on the
// next refresh, as decided in #313).
func TestUpdateUserStatusKeepsConcurrentLogin(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	target := &user.User{ID: 1, Roles: []string{"finance"}, Status: "inactive"}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		switch id {
		case admin.ID:
			return admin, nil
		case target.ID:
			cp := *target
			return &cp, nil
		}
		return nil, nil
	}
	setStatus := m.setStatus
	m.setStatus = func(ctx context.Context, id int64, status string) (*user.User, error) {
		fresh := "fresh-login-token"
		target.RefreshToken = &fresh // a login committed just before the write
		return setStatus(ctx, id, status)
	}

	result, err := svc.UpdateUserStatus(context.Background(), 1, "active", svc.accessHeader(t, 2))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if result.User.Status != "active" {
		t.Errorf("unexpected status: %q", result.User.Status)
	}
	if len(m.updatedUsers) != 0 || target.RefreshToken == nil || *target.RefreshToken != "fresh-login-token" {
		t.Error("the status change must not touch the refresh token")
	}
}

func TestUpdateUserStatusNotFound(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	_, err := svc.UpdateUserStatus(context.Background(), 999, "banned", svc.accessHeader(t, 2))
	assertKind(t, err, KindNotFound)
}

func TestUpdateUserStatusWriteError(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(context.Context, int64) (*user.User, error) { return admin, nil }
	m.setStatus = func(context.Context, int64, string) (*user.User, error) { return nil, errors.New("DB Error") }

	_, err := svc.UpdateUserStatus(context.Background(), 1, "banned", svc.accessHeader(t, 2))
	assertKind(t, err, KindInternal)
}

func TestUpdateUserStatusInvalidStatus(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	_, err := svc.UpdateUserStatus(context.Background(), 1, "nope", svc.accessHeader(t, 2))
	assertKind(t, err, KindInvalidInput)
}

func TestUpdateUserStatusMissingField(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	_, err := svc.UpdateUserStatus(context.Background(), 1, " ", svc.accessHeader(t, 2))
	assertKind(t, err, KindInvalidInput)
	if err.Error() != "Campo 'status' é obrigatório." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

// An admin who deactivates themselves could leave no active admin, and only an
// admin can reactivate accounts.
func TestUpdateUserStatusRejectsOwnDeactivation(t *testing.T) {
	for _, status := range []string{"inactive", "banned"} {
		m := newMockRepo()
		svc := newTestService(m)
		admin := &user.User{ID: 2, Roles: []string{"admin"}, Status: "active"}
		m.getByID = func(_ context.Context, id int64) (*user.User, error) {
			if id == admin.ID {
				return admin, nil
			}
			return nil, nil
		}

		_, err := svc.UpdateUserStatus(context.Background(), 2, status, svc.accessHeader(t, 2))
		assertKind(t, err, KindInvalidInput)
		if err.Error() != "Você não pode desativar a própria conta." {
			t.Errorf("status %q: unexpected message %q", status, err.Error())
		}
		if len(m.targeted) != 0 || len(m.updatedUsers) != 0 {
			t.Errorf("status %q: expected no write, got %v", status, m.targeted)
		}
	}
}

func TestUpdateUserStatusAllowsOwnActive(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}, Status: "active"}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	if _, err := svc.UpdateUserStatus(context.Background(), 2, "active", svc.accessHeader(t, 2)); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(m.targeted) != 1 || m.targeted[0] != "status:2=active" {
		t.Errorf("expected the status write, got %v", m.targeted)
	}
}

func TestUpdateUserStatusForbidden(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	regular := &user.User{ID: 3, Roles: []string{"finance"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == regular.ID {
			return regular, nil
		}
		return nil, nil
	}

	_, err := svc.UpdateUserStatus(context.Background(), 1, "banned", svc.accessHeader(t, 3))
	assertKind(t, err, KindForbidden)
}

func TestUpdateUserPasswordSuccess(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	target := userWithPassword(t, 1, "joao", "joao@mdca.org", "antiga1", []string{"finance"}, "inactive")
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		switch id {
		case admin.ID:
			return admin, nil
		case target.ID:
			return target, nil
		}
		return nil, nil
	}

	result, err := svc.UpdateUserPassword(context.Background(), 1, "novasenha", svc.accessHeader(t, 2))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if result.Message != "Senha do usuário atualizada com sucesso." {
		t.Errorf("unexpected message: %q", result.Message)
	}
	if result.User.ID != 1 || result.User.Status != "inactive" {
		t.Errorf("unexpected user: %+v", result.User)
	}
	// One targeted write, never the whole-row Update (it leaves password_hash out).
	if len(m.passwords) != 1 || len(m.updatedUsers) != 0 || len(m.targeted) != 0 {
		t.Fatalf("expected only a targeted password write, got %+v / %d whole-row updates / %v",
			m.passwords, len(m.updatedUsers), m.targeted)
	}
	got := m.passwords[0]
	if got.id != 1 {
		t.Errorf("expected the password of user 1 to be set, got %d", got.id)
	}
	if bcrypt.CompareHashAndPassword([]byte(got.passwordHash), []byte("novasenha")) != nil {
		t.Error("expected the new password to be stored hashed")
	}
	if !got.endSession {
		t.Error("expected the target's session to be ended")
	}
}

func TestUpdateUserPasswordOwnKeepsSession(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := userWithPassword(t, 2, "admin", "admin@mdca.org", "antiga1", []string{"admin"}, "active")
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	if _, err := svc.UpdateUserPassword(context.Background(), 2, "novasenha", svc.accessHeader(t, 2)); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(m.passwords) != 1 {
		t.Fatalf("expected one password write, got %+v", m.passwords)
	}
	if bcrypt.CompareHashAndPassword([]byte(m.passwords[0].passwordHash), []byte("novasenha")) != nil {
		t.Error("expected the new password to be stored")
	}
	if m.passwords[0].endSession {
		t.Error("expected the admin's own session to be kept")
	}
}

func TestUpdateUserPasswordWriteError(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(context.Context, int64) (*user.User, error) { return admin, nil }
	m.replacePassword = func(context.Context, int64, string, bool) (*user.User, error) {
		return nil, errors.New("DB Error")
	}

	_, err := svc.UpdateUserPassword(context.Background(), 1, "novasenha", svc.accessHeader(t, 2))
	assertKind(t, err, KindInternal)
}

func TestUpdateUserPasswordValidation(t *testing.T) {
	cases := []struct {
		password string
		message  string
	}{
		{"", "Campo 'password' é obrigatório."},
		{"12345", "Senha deve ter pelo menos 6 caracteres."},
		{strings.Repeat("a", 73), "Senha deve ter no máximo 72 bytes."},
		{strings.Repeat("é", 37), "Senha deve ter no máximo 72 bytes."}, // 37 runes, 74 bytes
	}
	for _, tc := range cases {
		m := newMockRepo()
		svc := newTestService(m)
		admin := &user.User{ID: 2, Roles: []string{"admin"}}
		m.getByID = func(_ context.Context, id int64) (*user.User, error) {
			if id == admin.ID {
				return admin, nil
			}
			return &user.User{ID: id}, nil
		}

		_, err := svc.UpdateUserPassword(context.Background(), 1, tc.password, svc.accessHeader(t, 2))
		assertKind(t, err, KindInvalidInput)
		if err.Error() != tc.message {
			t.Errorf("password %q: unexpected message %q", tc.password, err.Error())
		}
		if len(m.passwords) != 0 || len(m.updatedUsers) != 0 {
			t.Errorf("password %q: expected no update", tc.password)
		}
	}
}

// 72 bytes is bcrypt's limit itself, so it is accepted.
func TestUpdateUserPasswordAcceptsMaxLength(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return &user.User{ID: id}, nil
	}

	password := strings.Repeat("a", 72)
	if _, err := svc.UpdateUserPassword(context.Background(), 1, password, svc.accessHeader(t, 2)); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(m.passwords) != 1 || bcrypt.CompareHashAndPassword([]byte(m.passwords[0].passwordHash), []byte(password)) != nil {
		t.Error("expected the 72-byte password to be stored")
	}
}

func TestUpdateUserPasswordForbidden(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	regular := &user.User{ID: 3, Roles: []string{"management"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == regular.ID {
			return regular, nil
		}
		return &user.User{ID: id}, nil
	}

	// Even for their own account: only admins set passwords through this endpoint.
	for _, id := range []int64{1, 3} {
		_, err := svc.UpdateUserPassword(context.Background(), id, "novasenha", svc.accessHeader(t, 3))
		assertKind(t, err, KindForbidden)
	}
	if len(m.passwords) != 0 || len(m.updatedUsers) != 0 {
		t.Error("expected no update")
	}
}

func TestUpdateUserPasswordNotFound(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	admin := &user.User{ID: 2, Roles: []string{"admin"}}
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	_, err := svc.UpdateUserPassword(context.Background(), 99, "novasenha", svc.accessHeader(t, 2))
	assertKind(t, err, KindNotFound)
}

func TestUpdateUserPasswordUnauthenticated(t *testing.T) {
	svc := newTestService(newMockRepo())

	_, err := svc.UpdateUserPassword(context.Background(), 1, "novasenha", "")
	assertKind(t, err, KindAuthentication)
}

func TestRepoErrorPropagation(t *testing.T) {
	m := newMockRepo()
	m.getByEmail = func(context.Context, string) (*user.User, error) { return nil, errors.New("DB Error") }

	_, err := newTestService(m).Login(context.Background(), "john@example.com", "password123")
	assertKind(t, err, KindInternal)
	if messageOf(err) != "Erro interno do servidor." {
		t.Errorf("unexpected internal message: %q", messageOf(err))
	}
}

func TestDecodeTokenExpired(t *testing.T) {
	svc := newTestService(newMockRepo())
	expired, err := svc.createToken("1", tokenTypeAccess, -10*time.Second)
	if err != nil {
		t.Fatal(err)
	}

	_, err = svc.decodeToken(expired)
	assertKind(t, err, KindAuthentication)
	if err.Error() != "Token expirado." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestDecodeTokenInvalid(t *testing.T) {
	svc := newTestService(newMockRepo())
	_, err := svc.decodeToken("invalid.token.here")
	assertKind(t, err, KindAuthentication)
	if err.Error() != "Token inválido" {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestDecodeTokenWrongSigningMethod(t *testing.T) {
	svc := newTestService(newMockRepo())
	token, err := svc.createToken("1", tokenTypeAccess, svc.accessExpires)
	if err != nil {
		t.Fatal(err)
	}
	// Tamper with the algorithm claim: reuse payload but change alg.
	segments := strings.Split(token, ".")
	if len(segments) != 3 {
		t.Fatal("malformed token")
	}
	header, err := base64.RawURLEncoding.DecodeString(segments[0])
	if err != nil {
		t.Fatal(err)
	}
	header = []byte(strings.Replace(string(header), "HS256", "HS512", 1))
	segments[0] = base64.RawURLEncoding.EncodeToString(header)
	_, err = svc.decodeToken(strings.Join(segments, "."))
	assertKind(t, err, KindAuthentication)
}

// A password reset token (issued by internal/passwordreset with the same
// secret) must never be accepted as a session token.
func TestPasswordResetTokenRejected(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	u := &user.User{ID: 1, Roles: []string{"admin"}, Status: "active"}
	reset := svc.token(t, 1, "password_reset", 10*time.Minute)
	u.RefreshToken = &reset
	m.getByID = func(context.Context, int64) (*user.User, error) { return u, nil }

	_, err := svc.CurrentUser(context.Background(), "Bearer "+reset)
	assertKind(t, err, KindAuthentication)
	_, err = svc.Refresh(context.Background(), reset)
	assertKind(t, err, KindAuthentication)
	err = svc.Logout(context.Background(), reset)
	assertKind(t, err, KindAuthentication)
	if u.RefreshToken == nil {
		t.Error("logout with a password reset token must not clear the session")
	}
}
