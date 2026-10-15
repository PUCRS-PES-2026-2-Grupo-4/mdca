package account

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
)

type Handler struct {
	store    Store
	projects ProjectChecker
}

type ProjectChecker interface {
	Exists(ctx context.Context, id int64) (bool, error)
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

type flatCreateRequest struct {
	ProjectID *int64 `json:"projectId"`
	Name      string `json:"name"`
	Number    string `json:"number"`
	Bank      string `json:"bank"`
	Agency    string `json:"agency"`
}

type flatUpdateRequest struct {
	ProjectID *int64  `json:"projectId"`
	Name      *string `json:"name"`
	Number    *string `json:"number"`
	Bank      *string `json:"bank"`
	Agency    *string `json:"agency"`
}

type ErrorResponse struct {
	Error string `json:"error"`
}

func NewHandler(store Store, projects ProjectChecker) *Handler {
	return &Handler{store: store, projects: projects}
}

func (handler *Handler) RegisterRoutes(router *gin.RouterGroup) {
	accounts := router.Group("/projects/:projectId/accounts")
	accounts.GET("", handler.list)
	accounts.POST("", handler.create)
	accounts.GET("/:id", handler.get)
	accounts.PATCH("/:id", handler.update)
	accounts.DELETE("/:id", handler.delete)

	flat := router.Group("/accounts")
	flat.GET("", handler.listLookups)
	flat.POST("", handler.createFlat)
	flat.PUT("/:id", handler.updateFlat)
	flat.DELETE("/:id", handler.deleteFlat)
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

func (handler *Handler) listLookups(context *gin.Context) {
	accounts, err := handler.store.ListAll(context.Request.Context())
	if err != nil {
		writeFlatRepositoryError(context, err)
		return
	}
	lookups := make([]finance.LookupDTO, 0, len(accounts))
	for _, account := range accounts {
		lookups = append(lookups, finance.LookupDTO{ID: account.ID, Name: account.Name})
	}
	context.JSON(http.StatusOK, lookups)
}

func (handler *Handler) createFlat(context *gin.Context) {
	request := flatCreateRequest{}
	if !bindJSON(context, &request) {
		return
	}
	if request.ProjectID == nil || *request.ProjectID <= 0 {
		writeError(context, http.StatusBadRequest, "projectId é obrigatório.")
		return
	}
	if !handler.ensureProject(context, *request.ProjectID) {
		return
	}
	if err := validateFlatName(request.Name); err != nil {
		writeError(context, http.StatusBadRequest, err.Error())
		return
	}
	if err := validateFlatLengths(request.Number, request.Bank, request.Agency); err != nil {
		writeError(context, http.StatusBadRequest, err.Error())
		return
	}
	created := &Account{
		ProjectID: *request.ProjectID,
		Name:      strings.TrimSpace(request.Name),
		Number:    strings.TrimSpace(request.Number),
		Bank:      strings.TrimSpace(request.Bank),
		Agency:    strings.TrimSpace(request.Agency),
	}
	if err := handler.store.Create(context.Request.Context(), created); err != nil {
		writeFlatRepositoryError(context, err)
		return
	}
	context.JSON(http.StatusCreated, created)
}

func (handler *Handler) updateFlat(context *gin.Context) {
	id, ok := pathID(context, "id")
	if !ok {
		return
	}
	request := flatUpdateRequest{}
	if !bindJSON(context, &request) {
		return
	}
	if request.ProjectID == nil && request.Name == nil && request.Number == nil && request.Bank == nil && request.Agency == nil {
		current, err := handler.store.GetByID(context.Request.Context(), id)
		if err != nil {
			writeFlatRepositoryError(context, err)
			return
		}
		context.JSON(http.StatusOK, current)
		return
	}
	if request.ProjectID != nil {
		if *request.ProjectID <= 0 {
			writeError(context, http.StatusBadRequest, "projectId é obrigatório.")
			return
		}
		if !handler.ensureProject(context, *request.ProjectID) {
			return
		}
	}
	if request.Name != nil {
		if err := validateFlatName(*request.Name); err != nil {
			writeError(context, http.StatusBadRequest, err.Error())
			return
		}
		trimmed := strings.TrimSpace(*request.Name)
		request.Name = &trimmed
	}
	if err := validateFlatLengths(valueOf(request.Number), valueOf(request.Bank), valueOf(request.Agency)); err != nil {
		writeError(context, http.StatusBadRequest, err.Error())
		return
	}
	trimOptional(request.Number)
	trimOptional(request.Bank)
	trimOptional(request.Agency)
	updated, err := handler.store.UpdateByID(context.Request.Context(), id, UpdateInput{
		ProjectID: request.ProjectID,
		Name:      request.Name,
		Number:    request.Number,
		Bank:      request.Bank,
		Agency:    request.Agency,
	})
	if err != nil {
		writeFlatRepositoryError(context, err)
		return
	}
	context.JSON(http.StatusOK, updated)
}

func (handler *Handler) deleteFlat(context *gin.Context) {
	id, ok := pathID(context, "id")
	if !ok {
		return
	}
	if err := handler.store.DeleteByID(context.Request.Context(), id); err != nil {
		writeFlatRepositoryError(context, err)
		return
	}
	context.Status(http.StatusNoContent)
}

func (handler *Handler) ensureProject(context *gin.Context, projectID int64) bool {
	exists, err := handler.projects.Exists(context.Request.Context(), projectID)
	if err != nil {
		log.Printf("account: project check for %d: %v", projectID, err)
		return true
	}
	if !exists {
		writeError(context, http.StatusUnprocessableEntity, fmt.Sprintf("Projeto %d não existe.", projectID))
		return false
	}
	return true
}

func validateFlatName(name string) error {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return errors.New("name é obrigatório.")
	}
	if len(trimmed) > 120 {
		return errors.New("name muito longo: máximo 120 caracteres.")
	}
	return nil
}

func validateFlatLengths(number, bank, agency string) error {
	for _, field := range []struct {
		name  string
		value string
		limit int
	}{
		{name: "number", value: number, limit: 40},
		{name: "bank", value: bank, limit: 120},
		{name: "agency", value: agency, limit: 40},
	} {
		if len(field.value) > field.limit {
			return fmt.Errorf("%s muito longo: máximo %d caracteres.", field.name, field.limit)
		}
	}
	return nil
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
		if strings.TrimSpace(value) == "" {
			return fmt.Errorf("%s is required", names[index])
		}
		if len(value) > limits[index] {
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

func writeFlatRepositoryError(context *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		writeError(context, http.StatusNotFound, "Conta não encontrada.")
	case errors.Is(err, ErrInUse):
		writeError(context, http.StatusConflict, "Conta em uso por lançamentos.")
	case errors.Is(err, ErrProjectLocked):
		writeError(context, http.StatusConflict, "Conta com lançamentos ou orçamentos não pode mudar de projeto.")
	case errors.Is(err, ErrConflict):
		writeError(context, http.StatusConflict, "Conta já existe.")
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
