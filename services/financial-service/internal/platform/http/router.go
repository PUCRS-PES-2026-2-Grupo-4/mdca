package http

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/uptrace/bun"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/attachment"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/category"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/storage"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/transaction"
)

func NewRouter(db *bun.DB, objects storage.ObjectStore) http.Handler {
	router := gin.New()
	// Uploads maiores que isso vão para arquivo temporário em vez de memória.
	router.MaxMultipartMemory = 8 << 20
	router.Use(gin.Logger(), gin.Recovery())
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})
	api := router.Group("/api/v1")
	category.NewHandler(category.NewRepository(db)).RegisterRoutes(api)
	transaction.NewHandler(transaction.NewRepository(db)).RegisterRoutes(api)
	attachment.NewHandler(attachment.NewRepository(db), objects).RegisterRoutes(api)
	return router
}
