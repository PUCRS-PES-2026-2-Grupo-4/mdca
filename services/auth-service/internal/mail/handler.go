package mail

import (
	"context"
	"net/http"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/apperr"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/gin-gonic/gin"
)

// CurrentUserResolver resolves the Authorization header (auth.Service does).
type CurrentUserResolver interface {
	CurrentUser(ctx context.Context, authHeader string) (user.DTO, error)
}

type SettingsHandler struct {
	auth CurrentUserResolver
	svc  *SettingsService
}

func NewSettingsHandler(auth CurrentUserResolver, svc *SettingsService) *SettingsHandler {
	return &SettingsHandler{auth: auth, svc: svc}
}

func (h *SettingsHandler) Routes(r *gin.RouterGroup) {
	r.GET("/settings/smtp", h.get)
	r.PUT("/settings/smtp", h.update)
	r.POST("/settings/smtp/test", h.test)
}

type MessageResponse struct {
	Message string `json:"message" example:"E-mail de teste enviado para admin@example.com."`
}

func (h *SettingsHandler) requireAdmin(c *gin.Context) (user.DTO, bool) {
	current, err := h.auth.CurrentUser(c.Request.Context(), c.GetHeader("Authorization"))
	if err != nil {
		apperr.Write(c, err)
		return user.DTO{}, false
	}
	if !user.HasRole(current.Roles, "admin") {
		apperr.Write(c, apperr.Forbidden("Acesso negado. Apenas administradores podem gerenciar as configurações de e-mail."))
		return user.DTO{}, false
	}
	return current, true
}

// get godoc
// @Summary		Get the SMTP settings
// @Description	Returns the SMTP server used to send e-mails (password reset codes). The password is never returned; password_set tells whether one is stored. Requires the admin role.
// @Tags			settings
// @Produce		json
// @Security		BearerAuth
// @Success		200	{object}	SettingsView
// @Failure		401	{object}	apperr.Response	"Missing, invalid or expired access token"
// @Failure		403	{object}	apperr.Response	"Admin role required"
// @Failure		500	{object}	apperr.Response
// @Router			/api/v1/settings/smtp [get]
func (h *SettingsHandler) get(c *gin.Context) {
	if _, ok := h.requireAdmin(c); !ok {
		return
	}
	view, err := h.svc.View(c.Request.Context())
	if err != nil {
		apperr.Write(c, err)
		return
	}
	c.JSON(http.StatusOK, view)
}

// update godoc
// @Summary		Save the SMTP settings
// @Description	Validates and stores the SMTP settings. The password is stored encrypted (AES-256-GCM); send an empty password to keep the stored one. Requires the admin role.
// @Tags			settings
// @Accept			json
// @Produce		json
// @Security		BearerAuth
// @Param			payload	body		UpdateSettingsRequest	true	"SMTP settings"
// @Success		200		{object}	SettingsView
// @Failure		400		{object}	apperr.Response	"Missing or invalid fields"
// @Failure		401		{object}	apperr.Response	"Missing, invalid or expired access token"
// @Failure		403		{object}	apperr.Response	"Admin role required"
// @Failure		500		{object}	apperr.Response
// @Router			/api/v1/settings/smtp [put]
func (h *SettingsHandler) update(c *gin.Context) {
	current, ok := h.requireAdmin(c)
	if !ok {
		return
	}
	var req UpdateSettingsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		apperr.Write(c, apperr.InvalidInput("Corpo da requisição inválido."))
		return
	}
	view, err := h.svc.Update(c.Request.Context(), current.ID, req)
	if err != nil {
		apperr.Write(c, err)
		return
	}
	c.JSON(http.StatusOK, view)
}

// test godoc
// @Summary		Send a test e-mail
// @Description	Sends a test e-mail to the authenticated admin's own address using the stored SMTP settings. Requires the admin role.
// @Tags			settings
// @Produce		json
// @Security		BearerAuth
// @Success		200	{object}	MessageResponse
// @Failure		400	{object}	apperr.Response	"SMTP settings not configured"
// @Failure		401	{object}	apperr.Response	"Missing, invalid or expired access token"
// @Failure		403	{object}	apperr.Response	"Admin role required"
// @Failure		502	{object}	apperr.Response	"The SMTP server rejected or failed the delivery"
// @Failure		500	{object}	apperr.Response
// @Router			/api/v1/settings/smtp/test [post]
func (h *SettingsHandler) test(c *gin.Context) {
	current, ok := h.requireAdmin(c)
	if !ok {
		return
	}
	if err := h.svc.SendTest(c.Request.Context(), current.Email); err != nil {
		apperr.Write(c, err)
		return
	}
	c.JSON(http.StatusOK, MessageResponse{Message: "E-mail de teste enviado para " + current.Email + "."})
}
