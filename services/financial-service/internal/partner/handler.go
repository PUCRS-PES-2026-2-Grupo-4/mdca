package partner

import (
	"errors"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
)

const maxNameLength = 120

type Handler struct {
	store Store
}

func NewHandler(store Store) *Handler {
	return &Handler{store: store}
}

func (handler *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	partners := rg.Group("/partners")
	partners.GET("", handler.list)
	partners.POST("", handler.create)
	partners.GET("/:id", handler.get)
	partners.PUT("/:id", handler.update)
	partners.DELETE("/:id", handler.delete)
}

func (handler *Handler) list(context *gin.Context) {
	partners, err := handler.store.List(context.Request.Context())
	if err != nil {
		writeRepositoryError(context, err)
		return
	}
	lookups := make([]finance.LookupDTO, 0, len(partners))
	for _, partner := range partners {
		lookups = append(lookups, finance.LookupDTO{ID: partner.ID, Name: partner.Name})
	}
	context.JSON(http.StatusOK, lookups)
}

func (handler *Handler) create(context *gin.Context) {
	name, ok := bindName(context)
	if !ok {
		return
	}
	partner := &Partner{Name: name}
	if err := handler.store.Create(context.Request.Context(), partner); err != nil {
		writeRepositoryError(context, err)
		return
	}
	context.JSON(http.StatusCreated, partner)
}

func (handler *Handler) get(context *gin.Context) {
	id, ok := pathID(context)
	if !ok {
		return
	}
	partner, err := handler.store.Get(context.Request.Context(), id)
	if err != nil {
		writeRepositoryError(context, err)
		return
	}
	context.JSON(http.StatusOK, partner)
}

func (handler *Handler) update(context *gin.Context) {
	id, ok := pathID(context)
	if !ok {
		return
	}
	name, ok := bindName(context)
	if !ok {
		return
	}
	partner := &Partner{ID: id, Name: name}
	if err := handler.store.Update(context.Request.Context(), partner); err != nil {
		writeRepositoryError(context, err)
		return
	}
	context.JSON(http.StatusOK, partner)
}

func (handler *Handler) delete(context *gin.Context) {
	id, ok := pathID(context)
	if !ok {
		return
	}
	if err := handler.store.Delete(context.Request.Context(), id); err != nil {
		writeRepositoryError(context, err)
		return
	}
	context.Status(http.StatusNoContent)
}

func bindName(context *gin.Context) (string, bool) {
	body := struct {
		Name string `json:"name"`
	}{}
	if err := context.ShouldBindJSON(&body); err != nil {
		writeError(context, http.StatusBadRequest, "invalid JSON body")
		return "", false
	}
	name := strings.TrimSpace(body.Name)
	if name == "" {
		writeError(context, http.StatusBadRequest, "name é obrigatório.")
		return "", false
	}
	if len(name) > maxNameLength {
		writeError(context, http.StatusBadRequest, fmt.Sprintf("name muito longo: máximo %d caracteres.", maxNameLength))
		return "", false
	}
	return name, true
}

func pathID(context *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(context.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		writeError(context, http.StatusBadRequest, "id inválido.")
		return 0, false
	}
	return id, true
}

func writeRepositoryError(context *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		writeError(context, http.StatusNotFound, err.Error())
	case errors.Is(err, ErrConflict):
		writeError(context, http.StatusConflict, err.Error())
	default:
		log.Printf("partner: %v", err)
		writeError(context, http.StatusInternalServerError, "erro interno do servidor")
	}
}

func writeError(context *gin.Context, status int, message string) {
	context.JSON(status, gin.H{"error": message})
}
