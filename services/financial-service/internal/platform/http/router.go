package http

import (
	"net/http"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/account"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/budget"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/category"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/transaction"
	"github.com/gin-gonic/gin"
	"github.com/uptrace/bun"
)

func NewRouter(db *bun.DB) http.Handler {
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})
	api := router.Group("/api/v1")
	category.NewHandler(category.NewRepository(db)).RegisterRoutes(api)
	transaction.NewHandler(transaction.NewRepository(db)).RegisterRoutes(api)
	account.NewHandler(account.NewRepository(db)).RegisterRoutes(api)
	budget.NewHandler(budget.NewRepository(db)).RegisterRoutes(api)
	return router
}
