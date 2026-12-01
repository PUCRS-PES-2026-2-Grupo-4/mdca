package auth

import (
	"net/http"
	"strconv"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/apperr"
	"github.com/gin-gonic/gin"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) Routes(r *gin.RouterGroup) {
	r.POST("/register", h.register)
	r.POST("/login", h.login)
	r.POST("/logout", h.logout)
	r.POST("/refresh", h.refresh)
	r.GET("/me", h.me)
	r.GET("/users", h.listUsers)
	r.GET("/users/:id", h.getUser)
	r.PATCH("/users/:id/role", h.updateUserRole)
	r.PATCH("/users/:id/status", h.updateUserStatus)
	r.PATCH("/users/:id/password", h.updateUserPassword)
}

type LoginRequest struct {
	Email    string `json:"email" example:"john.doe@example.com"`
	Password string `json:"password" example:"supersecret"`
}

type TokenRequest struct {
	RefreshToken string `json:"refresh_token" example:"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"`
}

type RoleRequest struct {
	Role string `json:"role" enums:"finance,management,admin" example:"admin"`
}

type StatusRequest struct {
	Status string `json:"status" enums:"active,inactive,banned" example:"inactive"`
}

type PasswordRequest struct {
	Password string `json:"password" minLength:"6" maxLength:"72" example:"novasenha"`
}

type ErrorResponse struct {
	Error string `json:"error" example:"Credenciais inválidas."`
}

type MessageResponse struct {
	Message string `json:"message" example:"Logout realizado com sucesso."`
}

type AccessTokenResponse struct {
	AccessToken string `json:"access_token" example:"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"`
}

// register godoc
// @Summary		Register a new user
// @Description	Creates a user account. Requires the admin role. Username, email and password are required; role is optional and defaults to "finance". No tokens are returned: the new user signs in through /login.
// @Tags			auth
// @Accept			json
// @Produce		json
// @Security		BearerAuth
// @Param			payload	body		RegisterRequest	true	"New user payload"
// @Success		201		{object}	RegisterResult
// @Failure		400		{object}	ErrorResponse	"Missing or invalid fields"
// @Failure		401		{object}	ErrorResponse	"Missing, invalid or expired access token"
// @Failure		403		{object}	ErrorResponse	"Admin role required"
// @Failure		409		{object}	ErrorResponse	"Username or email already registered"
// @Failure		500		{object}	ErrorResponse
// @Router			/api/v1/register [post]
func (h *Handler) register(c *gin.Context) {
	var req RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Corpo da requisição inválido."})
		return
	}
	result, err := h.svc.Register(c.Request.Context(), req, authHeader(c))
	if err != nil {
		h.writeError(c, err)
		return
	}
	c.JSON(http.StatusCreated, result)
}

// login godoc
// @Summary		Authenticate and obtain a token pair
// @Description	Validates the credentials and returns a JWT access token plus a refresh token. A new refresh token is issued on every login. Only users with status "active" may log in: an inactive or banned user with the right password gets 401 "Usuário inativo ou bloqueado.".
// @Tags			auth
// @Accept			json
// @Produce		json
// @Param			payload	body		LoginRequest	true	"Credentials"
// @Success		200		{object}	TokenPair
// @Failure		400		{object}	ErrorResponse	"Missing email or password"
// @Failure		401		{object}	ErrorResponse	"Invalid credentials, or user inactive or banned"
// @Failure		500		{object}	ErrorResponse
// @Router			/api/v1/login [post]
func (h *Handler) login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Corpo da requisição inválido."})
		return
	}
	tokens, err := h.svc.Login(c.Request.Context(), req.Email, req.Password)
	if err != nil {
		h.writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, tokens)
}

// logout godoc
// @Summary		Invalidate a refresh token
// @Description	Clears the stored refresh token for the user, so it can no longer be exchanged for an access token.
// @Tags			auth
// @Accept			json
// @Produce		json
// @Param			payload	body		TokenRequest	true	"Refresh token to invalidate"
// @Success		200		{object}	MessageResponse
// @Failure		400		{object}	ErrorResponse	"Missing refresh token"
// @Failure		401		{object}	ErrorResponse	"Invalid refresh token"
// @Failure		500		{object}	ErrorResponse
// @Router			/api/v1/logout [post]
func (h *Handler) logout(c *gin.Context) {
	var req TokenRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Corpo da requisição inválido."})
		return
	}
	if err := h.svc.Logout(c.Request.Context(), req.RefreshToken); err != nil {
		h.writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, MessageResponse{Message: "Logout realizado com sucesso."})
}

// refresh godoc
// @Summary		Exchange a refresh token for a new access token
// @Description	Issues a new access token when the provided refresh token is valid and still matches the one stored for the user. If the user is no longer "active" (inactive or banned), the stored refresh token is revoked and the call returns 401 "Usuário inativo ou bloqueado.", which ends the session.
// @Tags			auth
// @Accept			json
// @Produce		json
// @Param			payload	body		TokenRequest	true	"Refresh token"
// @Success		200		{object}	AccessTokenResponse
// @Failure		400		{object}	ErrorResponse	"Missing refresh token"
// @Failure		401		{object}	ErrorResponse	"Invalid or expired refresh token, or user inactive or banned"
// @Failure		500		{object}	ErrorResponse
// @Router			/api/v1/refresh [post]
func (h *Handler) refresh(c *gin.Context) {
	var req TokenRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Corpo da requisição inválido."})
		return
	}
	accessToken, err := h.svc.Refresh(c.Request.Context(), req.RefreshToken)
	if err != nil {
		h.writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, AccessTokenResponse{AccessToken: accessToken})
}

// me godoc
// @Summary		Get the authenticated user
// @Description	Returns the profile of the user identified by the access token in the Authorization header.
// @Tags			users
// @Produce		json
// @Security		BearerAuth
// @Success		200	{object}	user.DTO
// @Failure		401	{object}	ErrorResponse	"Missing, invalid or expired access token"
// @Failure		500	{object}	ErrorResponse
// @Router			/api/v1/me [get]
func (h *Handler) me(c *gin.Context) {
	current, err := h.svc.CurrentUser(c.Request.Context(), authHeader(c))
	if err != nil {
		h.writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, current)
}

// listUsers godoc
// @Summary		List users
// @Description	Returns a paginated list of users. Requires the admin role.
// @Tags			users
// @Produce		json
// @Security		BearerAuth
// @Param			limit	query		int	false	"Maximum number of users to return"	default(10)
// @Param			offset	query		int	false	"Number of users to skip before returning results"	default(0)
// @Success		200	{object}	ListResult
// @Failure		400	{object}	ErrorResponse	"Non-integer limit or offset"
// @Failure		401	{object}	ErrorResponse	"Missing, invalid or expired access token"
// @Failure		403	{object}	ErrorResponse	"Admin role required"
// @Failure		500	{object}	ErrorResponse
// @Router			/api/v1/users [get]
func (h *Handler) listUsers(c *gin.Context) {
	limit, err := intQuery(c, "limit", 10)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Limit deve ser um inteiro."})
		return
	}
	offset, err := intQuery(c, "offset", 0)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Offset deve ser um inteiro."})
		return
	}
	result, err := h.svc.ListUsers(c.Request.Context(), authHeader(c), limit, offset)
	if err != nil {
		h.writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// getUser godoc
// @Summary		Get a user by ID
// @Description	Returns a single user. Callers may only fetch their own profile unless they have the admin role.
// @Tags			users
// @Produce		json
// @Security		BearerAuth
// @Param			id	path		int64	true	"User ID"
// @Success		200	{object}	user.DTO
// @Failure		401	{object}	ErrorResponse	"Missing, invalid or expired access token"
// @Failure		403	{object}	ErrorResponse	"Not allowed to access this user"
// @Failure		404	{object}	ErrorResponse	"User not found"
// @Failure		500	{object}	ErrorResponse
// @Router			/api/v1/users/{id} [get]
func (h *Handler) getUser(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Usuário não encontrado."})
		return
	}
	result, err := h.svc.GetUser(c.Request.Context(), id, authHeader(c))
	if err != nil {
		h.writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// updateUserRole godoc
// @Summary		Add a role to a user
// @Description	Appends the given role to the user roles, skipping it when the user already has it. Requires the admin role.
// @Tags			users
// @Accept			json
// @Produce		json
// @Security		BearerAuth
// @Param			id		path		int64			true	"User ID"
// @Param			payload	body		RoleRequest	true	"Role to add"
// @Success		200		{object}	UpdateResult
// @Failure		400		{object}	ErrorResponse	"Missing or invalid role"
// @Failure		401		{object}	ErrorResponse	"Missing, invalid or expired access token"
// @Failure		403		{object}	ErrorResponse	"Admin role required"
// @Failure		404		{object}	ErrorResponse	"User not found"
// @Failure		500		{object}	ErrorResponse
// @Router			/api/v1/users/{id}/role [patch]
func (h *Handler) updateUserRole(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Usuário não encontrado."})
		return
	}
	var req RoleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Corpo da requisição inválido."})
		return
	}
	result, err := h.svc.UpdateUserRole(c.Request.Context(), id, req.Role, authHeader(c))
	if err != nil {
		h.writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// updateUserStatus godoc
// @Summary		Update the status of a user
// @Description	Sets the user status to active, inactive or banned. Requires the admin role.
// @Tags			users
// @Accept			json
// @Produce		json
// @Security		BearerAuth
// @Param			id		path		int64				true	"User ID"
// @Param			payload	body		StatusRequest	true	"New user status"
// @Success		200		{object}	UpdateResult
// @Failure		400		{object}	ErrorResponse	"Missing or invalid status, or an admin setting their own account to a non-active status"
// @Failure		401		{object}	ErrorResponse	"Missing, invalid or expired access token"
// @Failure		403		{object}	ErrorResponse	"Admin role required"
// @Failure		404		{object}	ErrorResponse	"User not found"
// @Failure		500		{object}	ErrorResponse
// @Router			/api/v1/users/{id}/status [patch]
func (h *Handler) updateUserStatus(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Usuário não encontrado."})
		return
	}
	var req StatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Corpo da requisição inválido."})
		return
	}
	result, err := h.svc.UpdateUserStatus(c.Request.Context(), id, req.Status, authHeader(c))
	if err != nil {
		h.writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// updateUserPassword godoc
// @Summary		Set the password of a user
// @Description	Replaces the user password without exposing the current one. Admins may set any user's password, including their own. Setting another user's password also revokes that user's refresh token. Requires the admin role.
// @Tags			users
// @Accept			json
// @Produce		json
// @Security		BearerAuth
// @Param			id		path		int64			true	"User ID"
// @Param			payload	body		PasswordRequest	true	"New password"
// @Success		200		{object}	UpdateResult
// @Failure		400		{object}	ErrorResponse	"Missing password, shorter than 6 or longer than 72 bytes"
// @Failure		401		{object}	ErrorResponse	"Missing, invalid or expired access token"
// @Failure		403		{object}	ErrorResponse	"Admin role required"
// @Failure		404		{object}	ErrorResponse	"User not found"
// @Failure		500		{object}	ErrorResponse
// @Router			/api/v1/users/{id}/password [patch]
func (h *Handler) updateUserPassword(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Usuário não encontrado."})
		return
	}
	var req PasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Corpo da requisição inválido."})
		return
	}
	result, err := h.svc.UpdateUserPassword(c.Request.Context(), id, req.Password, authHeader(c))
	if err != nil {
		h.writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

func (h *Handler) writeError(c *gin.Context, err error) {
	apperr.Write(c, err)
}

func authHeader(c *gin.Context) string {
	return c.GetHeader("Authorization")
}

func intQuery(c *gin.Context, name string, fallback int) (int, error) {
	value := c.Query(name)
	if value == "" {
		return fallback, nil
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return 0, err
	}
	return parsed, nil
}
