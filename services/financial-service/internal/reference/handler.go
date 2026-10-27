package reference

import (
	"context"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/management"
)

type ProjectLister interface {
	List(ctx context.Context) ([]management.Project, error)
}

type Handler struct {
	projects ProjectLister
}

func NewHandler(projects ProjectLister) *Handler {
	return &Handler{projects: projects}
}

func (handler *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("/today", handler.today)
	rg.GET("/projects", handler.listProjects)
}

func (handler *Handler) today(context *gin.Context) {
	context.JSON(http.StatusOK, finance.TodayResponseDTO{Today: date.Today().String()})
}

func (handler *Handler) listProjects(context *gin.Context) {
	projects, err := handler.projects.List(context.Request.Context())
	if err != nil {
		log.Printf("reference: list projects: %v", err)
		writeError(context, http.StatusBadGateway, err.Error())
		return
	}
	lookups := make([]finance.LookupDTO, 0, len(projects))
	for _, project := range projects {
		lookups = append(lookups, finance.LookupDTO{ID: project.ID, Name: project.Name})
	}
	context.JSON(http.StatusOK, lookups)
}

func writeError(context *gin.Context, status int, message string) {
	context.JSON(status, gin.H{"error": message})
}
