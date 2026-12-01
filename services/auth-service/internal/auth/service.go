package auth

import (
	"context"
	"strconv"
	"strings"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"golang.org/x/crypto/bcrypt"
)

type TokenPair struct {
	AccessToken  string `json:"access_token" example:"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"`
	RefreshToken string `json:"refresh_token" example:"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"`
}

type RegisterRequest struct {
	Username string `json:"username" example:"johndoe"`
	Email    string `json:"email" example:"john.doe@example.com"`
	Password string `json:"password" minLength:"6" maxLength:"72" example:"supersecret"`
	Role     string `json:"role" enums:"finance,management,admin" example:"finance"`
}

// RegisterResult carries no tokens: the caller is the admin creating the account,
// and the new user signs in on their own through /login.
type RegisterResult struct {
	Message string   `json:"message" example:"Usuário registrado com sucesso."`
	User    user.DTO `json:"user"`
}

type UpdateResult struct {
	Message string   `json:"message" example:"Role do usuário atualizado com sucesso."`
	User    user.DTO `json:"user"`
}

type ListResult struct {
	Users  []user.DTO `json:"users"`
	Total  int        `json:"total" example:"42"`
	Limit  int        `json:"limit" example:"10"`
	Offset int        `json:"offset" example:"0"`
}

// msgInactiveUser is the 401 for an inactive or banned user. It is the same
// sentence as the 403 of the financial and management services ("usuário
// inativo ou bloqueado"), but capitalised and with a period like the other
// auth-service messages.
const msgInactiveUser = "Usuário inativo ou bloqueado."

type Service struct {
	users          user.Repository
	secret         []byte
	accessExpires  time.Duration
	refreshExpires time.Duration
}

func NewService(users user.Repository, secret string, accessExpires, refreshExpires int) *Service {
	return &Service{
		users:          users,
		secret:         []byte(secret),
		accessExpires:  time.Duration(accessExpires) * time.Second,
		refreshExpires: time.Duration(refreshExpires) * time.Second,
	}
}

// bcrypt rejects longer passwords; same limit as passwordreset.MaxPasswordLen,
// which this package cannot import (passwordreset tests import auth).
const (
	maxPasswordLen  = 72
	msgLongPassword = "Senha deve ter no máximo 72 bytes."
)

// Register creates a user account. Only admins may create accounts; the first
// admin is created by the migrate command (cmd/migrate).
func (s *Service) Register(ctx context.Context, req RegisterRequest, authHeader string) (RegisterResult, error) {
	current, err := s.CurrentUser(ctx, authHeader)
	if err != nil {
		return RegisterResult{}, err
	}
	if !user.HasRole(current.Roles, "admin") {
		return RegisterResult{}, errForbidden("Acesso negado. Apenas administradores podem cadastrar usuários.")
	}

	username := strings.TrimSpace(req.Username)
	email := strings.TrimSpace(req.Email)
	password := req.Password
	role := strings.ToLower(strings.TrimSpace(req.Role))

	if username == "" || email == "" || password == "" {
		return RegisterResult{}, errInvalidInput("Username, email e senha são obrigatórios.")
	}
	if len(password) < 6 {
		return RegisterResult{}, errInvalidInput("Senha deve ter pelo menos 6 caracteres.")
	}
	if len(password) > maxPasswordLen {
		return RegisterResult{}, errInvalidInput(msgLongPassword)
	}
	if role == "" {
		role = user.DefaultRole
	}
	if !user.IsValidRole(role) {
		return RegisterResult{}, errInvalidInput("Role inválido. Valores permitidos: %s", strings.Join(user.ValidRoles, ", "))
	}

	existing, err := s.users.GetByUsernameOrEmail(ctx, username, email)
	if err != nil {
		return RegisterResult{}, err
	}
	if existing != nil {
		return RegisterResult{}, errConflict("Username ou email já cadastrado.")
	}

	passwordHash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return RegisterResult{}, err
	}

	newUser := &user.User{
		Username:     username,
		Email:        email,
		PasswordHash: string(passwordHash),
		Roles:        []string{role},
		Status:       "active",
	}
	if err := s.users.Create(ctx, newUser); err != nil {
		return RegisterResult{}, err
	}

	return RegisterResult{Message: "Usuário registrado com sucesso.", User: newUser.ToDTO()}, nil
}

func (s *Service) Login(ctx context.Context, email, password string) (TokenPair, error) {
	if email == "" || password == "" {
		return TokenPair{}, errInvalidInput("Email e senha são obrigatórios.")
	}

	u, err := s.users.GetByEmail(ctx, email)
	if err != nil {
		return TokenPair{}, err
	}
	if u == nil || bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(password)) != nil {
		return TokenPair{}, errAuthentication("Credenciais inválidas.")
	}
	// Checked only after the password, so the status is never revealed to
	// someone who does not know it.
	if !u.IsActive() {
		return TokenPair{}, errAuthentication(msgInactiveUser)
	}

	sub := strconv.FormatInt(u.ID, 10)
	refreshToken, err := s.createToken(sub, tokenTypeRefresh, s.refreshExpires)
	if err != nil {
		return TokenPair{}, err
	}
	accessToken, err := s.createToken(sub, tokenTypeAccess, s.accessExpires)
	if err != nil {
		return TokenPair{}, err
	}

	// Only the refresh token is written, and only while the user is still
	// active with the password just checked: a ban issued during the bcrypt
	// check, or a password reset that committed meanwhile, must win instead of
	// being overwritten by a stale copy of the row.
	stored, err := s.users.StoreRefreshToken(ctx, u.ID, u.PasswordHash, refreshToken)
	if err != nil {
		return TokenPair{}, err
	}
	if !stored {
		return TokenPair{}, s.loginNotStored(ctx, u.ID)
	}

	return TokenPair{AccessToken: accessToken, RefreshToken: refreshToken}, nil
}

// loginNotStored explains why the refresh token of a login matched no row:
// the user stopped being active meanwhile, or (password changed, user gone)
// the credentials no longer hold.
func (s *Service) loginNotStored(ctx context.Context, id int64) error {
	u, err := s.users.GetByID(ctx, id)
	if err != nil {
		return err
	}
	if u != nil && !u.IsActive() {
		return errAuthentication(msgInactiveUser)
	}
	return errAuthentication("Credenciais inválidas.")
}

func (s *Service) Logout(ctx context.Context, refreshToken string) error {
	if refreshToken == "" {
		return errInvalidInput("Refresh token é obrigatório.")
	}

	token, err := s.decodeToken(refreshToken)
	if err != nil {
		return err
	}
	// Only session tokens end a session; a password reset token must not.
	if token.Type != tokenTypeRefresh && token.Type != tokenTypeAccess {
		return errAuthentication("Token inválido")
	}
	userID, err := parseID(token.Sub)
	if err != nil {
		return errAuthentication("Token inválido")
	}

	return s.users.ClearRefreshToken(ctx, userID)
}

func (s *Service) Refresh(ctx context.Context, refreshToken string) (string, error) {
	if refreshToken == "" {
		return "", errInvalidInput("Refresh token é obrigatório.")
	}

	token, err := s.decodeToken(refreshToken)
	if err != nil {
		return "", err
	}
	if token.Type != tokenTypeRefresh {
		return "", errAuthentication("Token de refresh inválido.")
	}
	userID, err := parseID(token.Sub)
	if err != nil {
		return "", errAuthentication("Token de refresh inválido.")
	}

	u, err := s.users.GetByID(ctx, userID)
	if err != nil {
		return "", err
	}
	if u == nil || u.RefreshToken == nil || *u.RefreshToken != refreshToken {
		return "", errAuthentication("Token de refresh inválido.")
	}
	// A user deactivated or banned after login loses the session here: the
	// refresh token is revoked and the client is sent back to the login. Only
	// this token is cleared (a newer login keeps its own), and no other column
	// is written, so a reactivation made meanwhile is not undone.
	if !u.IsActive() {
		if err := s.users.RevokeRefreshToken(ctx, u.ID, refreshToken); err != nil {
			return "", err
		}
		return "", errAuthentication(msgInactiveUser)
	}

	return s.createToken(strconv.FormatInt(u.ID, 10), tokenTypeAccess, s.accessExpires)
}

func (s *Service) CurrentUser(ctx context.Context, authHeader string) (user.DTO, error) {
	raw, err := bearerToken(authHeader)
	if err != nil {
		return user.DTO{}, errAuthentication("Authorization header inválido.")
	}

	token, err := s.decodeToken(raw)
	if err != nil {
		return user.DTO{}, err
	}
	if token.Type != tokenTypeAccess {
		return user.DTO{}, errAuthentication("Token inválido.")
	}
	userID, err := parseID(token.Sub)
	if err != nil {
		return user.DTO{}, errAuthentication("Token inválido.")
	}

	u, err := s.users.GetByID(ctx, userID)
	if err != nil {
		return user.DTO{}, err
	}
	if u == nil {
		return user.DTO{}, errAuthentication("Usuário não encontrado.")
	}

	return u.ToDTO(), nil
}

func (s *Service) ListUsers(ctx context.Context, authHeader string, limit, offset int) (ListResult, error) {
	current, err := s.CurrentUser(ctx, authHeader)
	if err != nil {
		return ListResult{}, err
	}
	if !user.HasRole(current.Roles, "admin") {
		return ListResult{}, errForbidden("Acesso negado. Apenas administradores podem listar usuários.")
	}

	users, err := s.users.ListAll(ctx, limit, offset)
	if err != nil {
		return ListResult{}, err
	}
	total, err := s.users.CountAll(ctx)
	if err != nil {
		return ListResult{}, err
	}

	dtos := make([]user.DTO, 0, len(users))
	for i := range users {
		dtos = append(dtos, users[i].ToDTO())
	}
	return ListResult{Users: dtos, Total: total, Limit: limit, Offset: offset}, nil
}

func (s *Service) GetUser(ctx context.Context, id int64, authHeader string) (user.DTO, error) {
	current, err := s.CurrentUser(ctx, authHeader)
	if err != nil {
		return user.DTO{}, err
	}
	if current.ID != id && !user.HasRole(current.Roles, "admin") {
		return user.DTO{}, errForbidden("Acesso negado. Você não tem permissão para acessar este usuário.")
	}

	u, err := s.users.GetByID(ctx, id)
	if err != nil {
		return user.DTO{}, err
	}
	if u == nil {
		return user.DTO{}, errNotFound("Usuário não encontrado.")
	}

	return u.ToDTO(), nil
}

func (s *Service) UpdateUserRole(ctx context.Context, id int64, role string, authHeader string) (UpdateResult, error) {
	current, err := s.CurrentUser(ctx, authHeader)
	if err != nil {
		return UpdateResult{}, err
	}
	if !user.HasRole(current.Roles, "admin") {
		return UpdateResult{}, errForbidden("Acesso negado. Apenas administradores podem atualizar roles.")
	}

	role = strings.ToLower(strings.TrimSpace(role))
	if role == "" {
		return UpdateResult{}, errInvalidInput("Campo 'role' é obrigatório.")
	}
	if !user.IsValidRole(role) {
		return UpdateResult{}, errInvalidInput("Role inválido. Valores permitidos: %s", strings.Join(user.ValidRoles, ", "))
	}

	u, err := s.users.GetByID(ctx, id)
	if err != nil {
		return UpdateResult{}, err
	}
	if u == nil {
		return UpdateResult{}, errNotFound("Usuário não encontrado.")
	}

	if !user.HasRole(u.Roles, role) {
		// Only roles is written: a whole-row write from this copy would undo a
		// login (refresh token) or status change made meanwhile.
		u, err = s.users.AddRole(ctx, id, role)
		if err != nil {
			return UpdateResult{}, err
		}
		if u == nil {
			return UpdateResult{}, errNotFound("Usuário não encontrado.")
		}
	}

	return UpdateResult{Message: "Role do usuário atualizado com sucesso.", User: u.ToDTO()}, nil
}

func (s *Service) UpdateUserStatus(ctx context.Context, id int64, status string, authHeader string) (UpdateResult, error) {
	current, err := s.CurrentUser(ctx, authHeader)
	if err != nil {
		return UpdateResult{}, err
	}
	if !user.HasRole(current.Roles, "admin") {
		return UpdateResult{}, errForbidden("Acesso negado. Apenas administradores podem atualizar status.")
	}

	status = strings.ToLower(strings.TrimSpace(status))
	if status == "" {
		return UpdateResult{}, errInvalidInput("Campo 'status' é obrigatório.")
	}
	if !user.IsValidStatus(status) {
		return UpdateResult{}, errInvalidInput("Status inválido. Valores permitidos: %s", strings.Join(user.ValidStatuses, ", "))
	}
	// Only an admin can reactivate an account, so self-deactivation could lock
	// out the last admin.
	if id == current.ID && status != user.StatusActive {
		return UpdateResult{}, errInvalidInput("Você não pode desativar a própria conta.")
	}

	// Only status is written, so a login landing meanwhile keeps its refresh
	// token (it is refused on the next refresh if the user is no longer active).
	u, err := s.users.SetStatus(ctx, id, status)
	if err != nil {
		return UpdateResult{}, err
	}
	if u == nil {
		return UpdateResult{}, errNotFound("Usuário não encontrado.")
	}

	return UpdateResult{Message: "Status do usuário atualizado com sucesso.", User: u.ToDTO()}, nil
}

// UpdateUserPassword lets an admin set a new password for any user, including
// themselves. Setting another user's password also revokes that user's refresh
// token, so their open sessions end when the current access token expires.
func (s *Service) UpdateUserPassword(ctx context.Context, id int64, password string, authHeader string) (UpdateResult, error) {
	current, err := s.CurrentUser(ctx, authHeader)
	if err != nil {
		return UpdateResult{}, err
	}
	if !user.HasRole(current.Roles, "admin") {
		return UpdateResult{}, errForbidden("Acesso negado. Apenas administradores podem alterar senhas.")
	}

	if password == "" {
		return UpdateResult{}, errInvalidInput("Campo 'password' é obrigatório.")
	}
	if len(password) < 6 {
		return UpdateResult{}, errInvalidInput("Senha deve ter pelo menos 6 caracteres.")
	}
	if len(password) > maxPasswordLen {
		return UpdateResult{}, errInvalidInput(msgLongPassword)
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return UpdateResult{}, err
	}
	// Only the password (and, for another user, the refresh token) is written:
	// the repository's whole-row Update leaves password_hash out, and a stale
	// copy would undo a status or role change made meanwhile.
	u, err := s.users.ReplacePassword(ctx, id, string(hash), id != current.ID)
	if err != nil {
		return UpdateResult{}, err
	}
	if u == nil {
		return UpdateResult{}, errNotFound("Usuário não encontrado.")
	}

	return UpdateResult{Message: "Senha do usuário atualizada com sucesso.", User: u.ToDTO()}, nil
}

func bearerToken(authHeader string) (string, error) {
	if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
		return "", errAuthentication("Authorization header inválido.")
	}
	token := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	if token == "" {
		return "", errAuthentication("Authorization header inválido.")
	}
	return token, nil
}

func parseID(value string) (int64, error) {
	return strconv.ParseInt(value, 10, 64)
}
