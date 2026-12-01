package http

import (
	"net/http"

	_ "github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/docs"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/account"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/attachment"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/audit"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/budget"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/category"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/auth"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/page"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/partner"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/management"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/storage"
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

func NewRouter(
	db *bun.DB,
	verifier auth.Verifier,
	managementServiceURL string,
	objects storage.ObjectStore,
) http.Handler {
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery(), cors)

	router.GET("/health", health)
	router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	api := router.Group(
		"/api/v1",
		auth.Middleware(verifier),
		auth.RequireAnyRole(auth.RoleAdmin, auth.RoleFinance),
	)

	resolver := management.NewResolver(
		management.NewClient(managementServiceURL),
	)
	txRepo := transaction.NewRepository(db, objects)

	category.NewHandler(category.NewRepository(db)).RegisterRoutes(api)
	transaction.NewHandler(txRepo, resolver).RegisterRoutes(api)
	account.NewHandler(account.NewRepository(db)).RegisterRoutes(api)
	budget.NewHandler(budget.NewRepository(db), txRepo, resolver).RegisterRoutes(api)
	partner.NewHandler(partner.NewRepository(db)).RegisterRoutes(api)
	reference.NewHandler(resolver).RegisterRoutes(api)
	page.NewHandler(page.NewRepository(db), resolver).RegisterRoutes(api)
	page.NewParceirosHandler(page.NewPartnersRepository(db), resolver).RegisterRoutes(api)
	attachment.NewHandler(attachment.NewRepository(db), objects).RegisterRoutes(api)
	audit.NewHandler(audit.NewRepository(db), resolver).RegisterRoutes(api)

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
