package partner

import (
	"errors"
	"fmt"
	"log"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/gin-gonic/gin"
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
	// partners.name is VARCHAR(120): Postgres counts characters, not bytes.
	if utf8.RuneCountInString(name) > maxNameLength {
		writeError(context, http.StatusBadRequest, fmt.Sprintf("name muito longo: máximo %d caracteres.", maxNameLength))
		return "", false
	}
	return name, true
}

func writeRepositoryError(context *gin.Context, err error) {
	switch {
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
