package http

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/ogusteam/mdca/financial-service/internal/account"
	"github.com/ogusteam/mdca/financial-service/internal/attachment"
	"github.com/ogusteam/mdca/financial-service/internal/budget"
	"github.com/ogusteam/mdca/financial-service/internal/category"
	"github.com/ogusteam/mdca/financial-service/internal/page"
	"github.com/ogusteam/mdca/financial-service/internal/partner"
	"github.com/ogusteam/mdca/financial-service/internal/platform/management"
	"github.com/ogusteam/mdca/financial-service/internal/reference"
	"github.com/ogusteam/mdca/financial-service/internal/transaction"
	"github.com/uptrace/bun"
)

// NewRouter wires every handler on /api/v1. The management resolver is shared:
// it answers project existence/name lookups for transactions, budgets and
// accounts, and feeds /today,/projects and the Visão geral (outage rules live
// in the resolver: names degrade to "", /projects → 502).
func NewRouter(db *bun.DB, managementServiceURL string) http.Handler {
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})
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
