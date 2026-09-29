package http

import (
	"net/http"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/auth"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/config"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/gin-gonic/gin"
	"github.com/uptrace/bun"
)

func NewRouter(cfg config.Config, db *bun.DB) (http.Handler, error) {
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())

	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	users := user.NewRepository(db)
	svc := auth.NewService(users, cfg.JWTSecret, cfg.AccessTokenExpires, cfg.RefreshTokenExpires)

	api := router.Group("/api/v1")
	auth.NewHandler(svc).Routes(api)

	return router, nil
}
