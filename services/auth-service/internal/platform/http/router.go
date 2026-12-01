package http

import (
	"net/http"
	"os"

	_ "github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/docs"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/auth"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/captcha"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/mail"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/passwordreset"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/config"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
	"github.com/uptrace/bun"
)

type HealthResponse struct {
	Status string `json:"status" example:"ok"`
}

// NewRouter builds the HTTP handler. waitBackground blocks until background
// work started by requests (password reset e-mails being sent) is done; call
// it after the server stopped accepting requests.
func NewRouter(cfg config.Config, db *bun.DB) (handler http.Handler, waitBackground func(), err error) {
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery(), cors)

	router.GET("/health", health)

	users := user.NewRepository(db)
	svc := auth.NewService(users, cfg.JWTSecret, cfg.AccessTokenExpires, cfg.RefreshTokenExpires)

	cipher, err := mail.NewCipher(cfg.SMTPEncryptionKey, cfg.JWTSecret)
	if err != nil {
		return nil, nil, err
	}
	var sender mail.Sender = mail.NewSMTPSender()
	if cfg.MailDriver == config.MailDriverLog {
		sender = mail.NewLogSender(os.Stdout)
	}
	smtpSettings := mail.NewSettingsService(mail.NewSettingsRepository(db), cipher, sender)
	mailer := mail.NewMailer(smtpSettings, sender, cfg.MailDriver == config.MailDriverSMTP)
	resets := passwordreset.NewService(
		passwordreset.NewRepository(db),
		users,
		captcha.New(cfg.JWTSecret, captcha.Options{}),
		mailer,
		cfg.JWTSecret,
	)

	api := router.Group("/api/v1")
	auth.NewHandler(svc).Routes(api)
	mail.NewSettingsHandler(svc, smtpSettings).Routes(api)
	passwordreset.NewHandler(resets).Routes(api)

	router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	return router, resets.Wait, nil
}

// health godoc
// @Summary		Liveness probe
// @Description	Reports whether the service is up. Does not require authentication.
// @Tags			health
// @Produce		json
// @Success		200	{object}	HealthResponse
// @Router			/health [get]
func health(c *gin.Context) {
	c.JSON(http.StatusOK, HealthResponse{Status: "ok"})
}
