package http

import (
	"net/http"

	_ "github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/docs"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/auth"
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

func NewRouter(cfg config.Config, db *bun.DB) (http.Handler, error) {
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())

	router.GET("/health", health)

	users := user.NewRepository(db)
	svc := auth.NewService(users, cfg.JWTSecret, cfg.AccessTokenExpires, cfg.RefreshTokenExpires)

	api := router.Group("/api/v1")
	auth.NewHandler(svc).Routes(api)

	router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	return router, nil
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
