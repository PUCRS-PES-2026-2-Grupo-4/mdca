package passwordreset

import (
	"errors"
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
	r.GET("/password-reset/challenge", h.challenge)
	r.POST("/password-reset/request", h.request)
	r.POST("/password-reset/verify", h.verify)
	r.POST("/password-reset/confirm", h.confirm)
}

type RequestBody struct {
	Email  string `json:"email" example:"john.doe@example.com"`
	Altcha string `json:"altcha" example:"eyJhbGdvcml0aG0iOiJTSEEtMjU2Ii4uLn0="`
}

type VerifyBody struct {
	Email string `json:"email" example:"john.doe@example.com"`
	Code  string `json:"code" example:"042137"`
}

type ConfirmBody struct {
	ResetToken string `json:"reset_token" example:"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"`
	Password   string `json:"password" minLength:"6" example:"nova-senha"`
}

type ThrottledResponse struct {
	Error             string `json:"error" example:"Aguarde antes de solicitar um novo código."`
	RetryAfterSeconds int    `json:"retry_after_seconds" example:"42"`
}

type MessageResponse struct {
	Message string `json:"message" example:"Senha redefinida com sucesso."`
}

func badBody(c *gin.Context) {
	apperr.Write(c, apperr.InvalidInput("Corpo da requisição inválido."))
}

// challenge godoc
// @Summary		Get a captcha challenge
// @Description	Returns an ALTCHA proof-of-work challenge (valid for 5 minutes, single use). Solve it with the ALTCHA widget and send the base64 payload as "altcha" to POST /api/v1/password-reset/request.
// @Tags			password-reset
// @Produce		json
// @Success		200	{object}	captcha.Challenge
// @Failure		500	{object}	apperr.Response
// @Router			/api/v1/password-reset/challenge [get]
func (h *Handler) challenge(c *gin.Context) {
	ch, err := h.svc.Challenge()
	if err != nil {
		apperr.Write(c, err)
		return
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, ch)
}

// request godoc
// @Summary		Request a password reset code
// @Description	Sends a 6-digit code (valid for 10 minutes) to the e-mail when it belongs to an active user. The answer is the same for unknown e-mails. Sends per e-mail are throttled: after the 1st, 2nd, 3rd, 4th and 5th+ send the next one waits 1, 5, 15, 30 and 60 minutes (the count resets after 24h without sends). retry_after_seconds is the wait before the next request.
// @Tags			password-reset
// @Accept			json
// @Produce		json
// @Param			payload	body		RequestBody	true	"E-mail and solved captcha"
// @Success		202		{object}	RequestResult
// @Failure		400		{object}	apperr.Response		"Invalid e-mail or invalid/expired captcha"
// @Failure		429		{object}	ThrottledResponse	"Too soon; also sent in the Retry-After header"
// @Failure		500		{object}	apperr.Response
// @Router			/api/v1/password-reset/request [post]
func (h *Handler) request(c *gin.Context) {
	var body RequestBody
	if err := c.ShouldBindJSON(&body); err != nil {
		badBody(c)
		return
	}
	result, err := h.svc.Request(c.Request.Context(), body.Email, body.Altcha)
	if err != nil {
		var throttled *ThrottleError
		if errors.As(err, &throttled) {
			c.Header("Retry-After", strconv.Itoa(throttled.RetryAfter))
			c.JSON(http.StatusTooManyRequests, ThrottledResponse{Error: MsgThrottled, RetryAfterSeconds: throttled.RetryAfter})
			return
		}
		apperr.Write(c, err)
		return
	}
	c.JSON(http.StatusAccepted, result)
}

// verify godoc
// @Summary		Verify a password reset code
// @Description	Exchanges the e-mailed code for a reset token valid for 10 minutes. The code is single use and is invalidated after 5 wrong attempts. Every failure answers 400 with the same message.
// @Tags			password-reset
// @Accept			json
// @Produce		json
// @Param			payload	body		VerifyBody	true	"E-mail and code"
// @Success		200		{object}	VerifyResult
// @Failure		400		{object}	apperr.Response	"Invalid, expired or locked code"
// @Failure		500		{object}	apperr.Response
// @Router			/api/v1/password-reset/verify [post]
func (h *Handler) verify(c *gin.Context) {
	var body VerifyBody
	if err := c.ShouldBindJSON(&body); err != nil {
		badBody(c)
		return
	}
	result, err := h.svc.Verify(c.Request.Context(), body.Email, body.Code)
	if err != nil {
		apperr.Write(c, err)
		return
	}
	c.JSON(http.StatusOK, result)
}

// confirm godoc
// @Summary		Set a new password
// @Description	Sets the new password (at least 6 characters) with the reset token from /password-reset/verify. The token is single use. The user's refresh token is revoked, so no session can be renewed; access tokens already issued are not revoked and stay valid until they expire naturally (at most ACCESS_TOKEN_EXPIRES, 15 minutes by default).
// @Tags			password-reset
// @Accept			json
// @Produce		json
// @Param			payload	body		ConfirmBody	true	"Reset token and new password"
// @Success		200		{object}	MessageResponse
// @Failure		400		{object}	apperr.Response	"Short password or invalid, expired or used reset token"
// @Failure		500		{object}	apperr.Response
// @Router			/api/v1/password-reset/confirm [post]
func (h *Handler) confirm(c *gin.Context) {
	var body ConfirmBody
	if err := c.ShouldBindJSON(&body); err != nil {
		badBody(c)
		return
	}
	if err := h.svc.Confirm(c.Request.Context(), body.ResetToken, body.Password); err != nil {
		apperr.Write(c, err)
		return
	}
	c.JSON(http.StatusOK, MessageResponse{Message: MsgPasswordReset})
}
