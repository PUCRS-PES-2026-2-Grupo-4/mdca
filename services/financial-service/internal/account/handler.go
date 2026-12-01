package account

import (
	"errors"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
)

type Handler struct {
	store Store
}

type CreateRequest struct {
	Name   string `json:"name" validate:"required"`
	Number string `json:"number" validate:"required"`
	Bank   string `json:"bank" validate:"required"`
	Agency string `json:"agency" validate:"required"`
}

type UpdateRequest struct {
	Name   *string `json:"name"`
	Number *string `json:"number"`
	Bank   *string `json:"bank"`
	Agency *string `json:"agency"`
}

type ErrorResponse struct {
	Error string `json:"error"`
}

func NewHandler(store Store) *Handler {
	return &Handler{store: store}
}

func (handler *Handler) RegisterRoutes(router *gin.RouterGroup) {
	accounts := router.Group("/projects/:projectId/accounts")
	accounts.GET("", handler.list)
	accounts.POST("", handler.create)
	accounts.GET("/:id", handler.get)
	accounts.PATCH("/:id", handler.update)
	accounts.DELETE("/:id", handler.delete)

	router.GET("/accounts", handler.listLookups)
}

// list godoc
// @Summary Lista contas de um projeto
// @Tags accounts
// @Produce json
// @Param projectId path int true "ID do projeto" minimum(1)
// @Success 200 {array} Account
// @Failure 400 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/projects/{projectId}/accounts [get]
func (handler *Handler) list(context *gin.Context) {
	projectID, ok := pathID(context, "projectId")
	if !ok {
		return
	}
	accounts, err := handler.store.ListByProject(context.Request.Context(), projectID)
	if err != nil {
		writeRepositoryError(context, err)
		return
	}
	context.JSON(http.StatusOK, accounts)
}

// get godoc
// @Summary Busca uma conta do projeto
// @Tags accounts
// @Produce json
// @Param projectId path int true "ID do projeto" minimum(1)
// @Param id path int true "ID da conta" minimum(1)
// @Success 200 {object} Account
// @Failure 400 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/projects/{projectId}/accounts/{id} [get]
func (handler *Handler) get(context *gin.Context) {
	projectID, ok := pathID(context, "projectId")
	if !ok {
		return
	}
	id, ok := pathID(context, "id")
	if !ok {
		return
	}
	account, err := handler.store.GetByProject(context.Request.Context(), projectID, id)
	if errors.Is(err, ErrNotFound) {
		writeError(context, http.StatusNotFound, "account not found")
		return
	}
	if err != nil {
		writeRepositoryError(context, err)
		return
	}
	context.JSON(http.StatusOK, account)
}

// create godoc
// @Summary Cria uma conta no projeto
// @Tags accounts
// @Accept json
// @Produce json
// @Param projectId path int true "ID do projeto" minimum(1)
// @Param body body CreateRequest true "Dados da requisição"
// @Success 201 {object} Account
// @Failure 400 {object} ErrorResponse
// @Failure 409 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/projects/{projectId}/accounts [post]
func (handler *Handler) create(context *gin.Context) {
	projectID, ok := pathID(context, "projectId")
	if !ok {
		return
	}
	request := CreateRequest{}
	if !bindJSON(context, &request) {
		return
	}
	if err := validateFields(request.Name, request.Number, request.Bank, request.Agency); err != nil {
		writeError(context, http.StatusBadRequest, err.Error())
		return
	}

	newAccount := &Account{ProjectID: projectID, Name: strings.TrimSpace(request.Name), Number: strings.TrimSpace(request.Number), Bank: strings.TrimSpace(request.Bank), Agency: strings.TrimSpace(request.Agency)}
	if err := handler.store.Create(context.Request.Context(), newAccount); err != nil {
		writeRepositoryError(context, err)
		return
	}
	context.JSON(http.StatusCreated, newAccount)
}

// update godoc
// @Summary Atualiza campos de uma conta
// @Tags accounts
// @Accept json
// @Produce json
// @Param projectId path int true "ID do projeto" minimum(1)
// @Param id path int true "ID da conta" minimum(1)
// @Param body body UpdateRequest true "Dados da requisição"
// @Success 200 {object} Account
// @Failure 400 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 409 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/projects/{projectId}/accounts/{id} [patch]
func (handler *Handler) update(context *gin.Context) {
	projectID, ok := pathID(context, "projectId")
	if !ok {
		return
	}
	id, ok := pathID(context, "id")
	if !ok {
		return
	}
	request := UpdateRequest{}
	if !bindJSON(context, &request) {
		return
	}
	if request.Name == nil && request.Number == nil && request.Bank == nil && request.Agency == nil {
		writeError(context, http.StatusBadRequest, "at least one field is required")
		return
	}
	fields := []string{valueOf(request.Name), valueOf(request.Number), valueOf(request.Bank), valueOf(request.Agency)}
	if err := validateOptionalFields(fields, request.Name != nil, request.Number != nil, request.Bank != nil, request.Agency != nil); err != nil {
		writeError(context, http.StatusBadRequest, err.Error())
		return
	}

	trimOptional(request.Name)
	trimOptional(request.Number)
	trimOptional(request.Bank)
	trimOptional(request.Agency)
	updated, err := handler.store.Update(context.Request.Context(), projectID, id, UpdateInput{Name: request.Name, Number: request.Number, Bank: request.Bank, Agency: request.Agency})
	if errors.Is(err, ErrNotFound) {
		writeError(context, http.StatusNotFound, "account not found")
		return
	}
	if err != nil {
		writeRepositoryError(context, err)
		return
	}
	context.JSON(http.StatusOK, updated)
}

// delete godoc
// @Summary Exclui uma conta do projeto
// @Tags accounts
// @Produce json
// @Param projectId path int true "ID do projeto" minimum(1)
// @Param id path int true "ID da conta" minimum(1)
// @Success 204 "Sem conteúdo"
// @Failure 400 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 409 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/projects/{projectId}/accounts/{id} [delete]
func (handler *Handler) delete(context *gin.Context) {
	projectID, ok := pathID(context, "projectId")
	if !ok {
		return
	}
	id, ok := pathID(context, "id")
	if !ok {
		return
	}
	if err := handler.store.Delete(context.Request.Context(), projectID, id); err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(context, http.StatusNotFound, "account not found")
			return
		}
		writeRepositoryError(context, err)
		return
	}
	context.Status(http.StatusNoContent)
}

// listLookups is the flat {id, name, projectId} lookup of every account (form selects).
// @Summary Lista todas as contas (id e nome)
// @Tags accounts
// @Produce json
// @Success 200 {array} finance.AccountLookupDTO
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/accounts [get]
func (handler *Handler) listLookups(context *gin.Context) {
	accounts, err := handler.store.ListAll(context.Request.Context())
	if err != nil {
		writeRepositoryError(context, err)
		return
	}
	lookups := make([]finance.AccountLookupDTO, 0, len(accounts))
	for _, account := range accounts {
		lookups = append(lookups, finance.AccountLookupDTO{ID: account.ID, Name: account.Name, ProjectID: account.ProjectID})
	}
	context.JSON(http.StatusOK, lookups)
}

func pathID(context *gin.Context, name string) (int64, bool) {
	id, err := strconv.ParseInt(context.Param(name), 10, 64)
	if err != nil || id <= 0 {
		writeError(context, http.StatusBadRequest, fmt.Sprintf("%s must be a positive integer", name))
		return 0, false
	}
	return id, true
}

func bindJSON(context *gin.Context, target any) bool {
	if err := context.ShouldBindJSON(target); err != nil {
		writeError(context, http.StatusBadRequest, "invalid JSON body")
		return false
	}
	return true
}

func validateFields(name, number, bank, agency string) error {
	return validateOptionalFields([]string{name, number, bank, agency}, true, true, true, true)
}

func validateOptionalFields(values []string, present ...bool) error {
	limits := []int{120, 40, 120, 40}
	names := []string{"name", "number", "bank", "agency"}
	for index, value := range values {
		if !present[index] {
			continue
		}
		// The value is stored trimmed in a VARCHAR(n), which counts characters.
		value = strings.TrimSpace(value)
		if value == "" {
			return fmt.Errorf("%s is required", names[index])
		}
		if utf8.RuneCountInString(value) > limits[index] {
			return fmt.Errorf("%s exceeds maximum length of %d", names[index], limits[index])
		}
	}
	return nil
}

func valueOf(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

func trimOptional(value *string) {
	if value != nil {
		*value = strings.TrimSpace(*value)
	}
}

func writeRepositoryError(context *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		writeError(context, http.StatusNotFound, err.Error())
	case errors.Is(err, ErrConflict), errors.Is(err, ErrInUse):
		writeError(context, http.StatusConflict, err.Error())
	default:
		log.Printf("account: %v", err)
		writeInternalError(context)
	}
}

func writeInternalError(context *gin.Context) {
	writeError(context, http.StatusInternalServerError, "internal server error")
}

func writeError(context *gin.Context, status int, message string) {
	context.JSON(status, gin.H{"error": message})
}
