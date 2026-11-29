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

	updatedUsers []*user.User
}

var _ user.Repository = (*mockRepo)(nil)

func (m *mockRepo) GetByID(ctx context.Context, id int64) (*user.User, error) {
	return m.getByID(ctx, id)
}

func (m *mockRepo) GetByEmail(ctx context.Context, email string) (*user.User, error) {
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
	if u.RefreshToken == nil || *u.RefreshToken != pair.RefreshToken {
		t.Error("refresh token was not stored on the user")
	}
	if len(m.updatedUsers) == 0 {
		t.Error("expected user update to persist refresh token")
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
	u := &user.User{ID: 1, Roles: []string{"finance"}}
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
	if u.RefreshToken != nil {
		t.Error("expected refresh token to be cleared")
	}
	if len(m.updatedUsers) == 0 {
		t.Error("expected user update during logout")
	}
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
	if len(m.updatedUsers) == 0 {
		t.Error("expected user update")
	}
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
	if len(m.updatedUsers) != 0 {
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
	if len(m.updatedUsers) == 0 {
		t.Error("expected user update")
	}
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
	oldRefresh := "old-refresh"
	target := userWithPassword(t, 1, "joao", "joao@mdca.org", "antiga1", []string{"finance"}, "active")
	target.RefreshToken = &oldRefresh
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
	if len(m.updatedUsers) != 1 {
		t.Fatalf("expected one update, got %d", len(m.updatedUsers))
	}
	if bcrypt.CompareHashAndPassword([]byte(target.PasswordHash), []byte("novasenha")) != nil {
		t.Error("expected the new password to be stored")
	}
	if bcrypt.CompareHashAndPassword([]byte(target.PasswordHash), []byte("antiga1")) == nil {
		t.Error("expected the old password to stop working")
	}
	if target.RefreshToken != nil {
		t.Error("expected the target's refresh token to be revoked")
	}
}

func TestUpdateUserPasswordOwnKeepsSession(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	refresh := "admin-refresh"
	admin := userWithPassword(t, 2, "admin", "admin@mdca.org", "antiga1", []string{"admin"}, "active")
	admin.RefreshToken = &refresh
	m.getByID = func(_ context.Context, id int64) (*user.User, error) {
		if id == admin.ID {
			return admin, nil
		}
		return nil, nil
	}

	if _, err := svc.UpdateUserPassword(context.Background(), 2, "novasenha", svc.accessHeader(t, 2)); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if bcrypt.CompareHashAndPassword([]byte(admin.PasswordHash), []byte("novasenha")) != nil {
		t.Error("expected the new password to be stored")
	}
	if admin.RefreshToken == nil || *admin.RefreshToken != refresh {
		t.Error("expected the admin's own session to be kept")
	}
}

func TestUpdateUserPasswordValidation(t *testing.T) {
	cases := []struct {
		password string
		message  string
	}{
		{"", "Campo 'password' é obrigatório."},
		{"12345", "Senha deve ter pelo menos 6 caracteres."},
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
		if len(m.updatedUsers) != 0 {
			t.Errorf("password %q: expected no update", tc.password)
		}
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
	if len(m.updatedUsers) != 0 {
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

func TestBlockedUserCannotLogin(t *testing.T) {
	for _, status := range []string{"inactive", "banned"} {
		m := newMockRepo()
		svc := newTestService(m)
		u := userWithPassword(t, 1, "johndoe", "john@example.com", "password123", []string{"finance"}, status)
		m.getByEmail = func(context.Context, string) (*user.User, error) { return u, nil }

		_, err := svc.Login(context.Background(), "john@example.com", "password123")
		assertKind(t, err, KindForbidden)
		if err.Error() != blockedMessage {
			t.Errorf("status %q: unexpected message %q", status, err.Error())
		}
		if len(m.updatedUsers) != 0 {
			t.Errorf("status %q: expected no refresh token to be stored", status)
		}
	}
}

func TestBlockedUserWrongPasswordStaysGeneric(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	u := userWithPassword(t, 1, "johndoe", "john@example.com", "password123", []string{"finance"}, "inactive")
	m.getByEmail = func(context.Context, string) (*user.User, error) { return u, nil }

	_, err := svc.Login(context.Background(), "john@example.com", "wrong")
	assertKind(t, err, KindAuthentication)
	if err.Error() != "Credenciais inválidas." {
		t.Errorf("unexpected message: %q", err.Error())
	}
}

func TestBlockedUserCannotRefresh(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	refresh := svc.token(t, 1, tokenTypeRefresh, svc.refreshExpires)
	u := &user.User{ID: 1, Status: "inactive", RefreshToken: &refresh}
	m.getByID = func(context.Context, int64) (*user.User, error) { return u, nil }

	_, err := svc.Refresh(context.Background(), refresh)
	assertKind(t, err, KindAuthentication)
}

func TestBlockedUserTokenRejectedByCurrentUser(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	u := &user.User{ID: 1, Roles: []string{"admin"}, Status: "banned"}
	m.getByID = func(context.Context, int64) (*user.User, error) { return u, nil }

	_, err := svc.CurrentUser(context.Background(), svc.accessHeader(t, 1))
	assertKind(t, err, KindAuthentication)

	// A deactivated admin also loses the admin endpoints.
	_, err = svc.ListUsers(context.Background(), svc.accessHeader(t, 1), 10, 0)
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
