package http

import (
	"net/http"

	_ "github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/docs"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/account"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/attachment"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/budget"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/category"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/page"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/partner"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/management"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/reference"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/transaction"
	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
	"github.com/uptrace/bun"
)

type HealthResponse struct {
	Status string `json:"status"`
}

// NewRouter wires every handler on /api/v1. The management resolver is shared:
// it answers project existence/name lookups for transactions, budgets and
// accounts, and feeds /today,/projects and the Visão geral (outage rules live
// in the resolver: names degrade to "", /projects → 502).
func NewRouter(db *bun.DB, managementServiceURL string) http.Handler {
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())
	router.GET("/health", health)
	router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))
	api := router.Group("/api/v1")

	resolver := management.NewResolver(management.NewClient(managementServiceURL))
	txRepo := transaction.NewRepository(db)

	category.NewHandler(category.NewRepository(db)).RegisterRoutes(api)
	transaction.NewHandler(txRepo, resolver).RegisterRoutes(api)
	account.NewHandler(account.NewRepository(db), resolver).RegisterRoutes(api)
	budget.NewHandler(budget.NewRepository(db), txRepo, resolver).RegisterRoutes(api)
	partner.NewHandler(partner.NewRepository(db)).RegisterRoutes(api)
	reference.NewHandler(resolver).RegisterRoutes(api)
	page.NewHandler(page.NewRepository(db), resolver).RegisterRoutes(api)
	attachment.NewHandler(attachment.NewRepository(db)).RegisterRoutes(api)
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
