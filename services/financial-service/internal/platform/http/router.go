package http

import (
	"net/http"

	_ "github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/docs"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/account"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/budget"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/category"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/transaction"
	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
	"github.com/uptrace/bun"
)

type HealthResponse struct {
	Status string `json:"status"`
}

func NewRouter(db *bun.DB) http.Handler {
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())
	router.GET("/health", health)
	router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))
	api := router.Group("/api/v1")
	category.NewHandler(category.NewRepository(db)).RegisterRoutes(api)
	transaction.NewHandler(transaction.NewRepository(db)).RegisterRoutes(api)
	account.NewHandler(account.NewRepository(db)).RegisterRoutes(api)
	budget.NewHandler(budget.NewRepository(db)).RegisterRoutes(api)
	return router
}

// health godoc
// @Summary Verifica a saúde do serviço
// @Tags health
// @Produce json
// @Success 200 {object} HealthResponse
// @Router /health [get]
func health(c *gin.Context) {
	c.JSON(http.StatusOK, HealthResponse{Status: "ok"})
}
