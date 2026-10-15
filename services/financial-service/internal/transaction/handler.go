package transaction

import (
	"errors"
	"log"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

const dateLayout = "2006-01-02"

// amountPattern matches a positive NUMERIC(14, 2) value, e.g. "1500" or "1500.50".
var amountPattern = regexp.MustCompile(`^\d{1,12}(\.\d{1,2})?$`)

// Input is the request body accepted when creating or updating a transaction.
type Input struct {
	AccountID           int64  `json:"accountId" binding:"required,gt=0"`
	PairedTransactionID *int64 `json:"pairedTransactionId" binding:"omitempty,gt=0"`
	Status              string `json:"status" binding:"required,oneof=pago pendente cancelado"`
	Amount              string `json:"amount" binding:"required"`
	Date                string `json:"date" binding:"required"`
	Type                string `json:"type" binding:"required,oneof=entrada saida planejado"`
	Notes               string `json:"notes"`
	CategoryID          int64  `json:"categoryId" binding:"required,gt=0"`
	BudgetID            *int64 `json:"budgetId" binding:"omitempty,gt=0"`
}

type ErrorResponse struct {
	Error string `json:"error"`
}

type Handler struct {
	store Store
}

func NewHandler(store Store) *Handler {
	return &Handler{store: store}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	g := rg.Group("/transactions")
	g.GET("", h.list)
	g.POST("", h.create)
	g.GET("/:id", h.get)
	g.PUT("/:id", h.update)
	g.DELETE("/:id", h.delete)
}

// list godoc
// @Summary Lista lançamentos
// @Tags transactions
// @Produce json
// @Param accountId query int false "Filtrar por conta" minimum(1)
// @Param categoryId query int false "Filtrar por categoria" minimum(1)
// @Param budgetId query int false "Filtrar por orçamento" minimum(1)
// @Param type query string false "Tipo" Enums(entrada,saida,planejado)
// @Param status query string false "Status" Enums(pago,pendente,cancelado)
// @Param from query string false "Data inicial (AAAA-MM-DD)"
// @Param to query string false "Data final (AAAA-MM-DD)"
// @Success 200 {array} Transaction
// @Failure 400 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/transactions [get]
func (h *Handler) list(c *gin.Context) {
	f, ok := parseFilter(c)
	if !ok {
		return
	}
	transactions, err := h.store.List(c.Request.Context(), f)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, transactions)
}

// get godoc
// @Summary Busca um lançamento
// @Tags transactions
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Success 200 {object} Transaction
// @Failure 400 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/transactions/{id} [get]
func (h *Handler) get(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	t, err := h.store.Get(c.Request.Context(), id)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, t)
}

// create godoc
// @Summary Cria um lançamento
// @Tags transactions
// @Accept json
// @Produce json
// @Param body body Input true "Dados da requisição"
// @Success 201 {object} Transaction
// @Failure 400 {object} ErrorResponse
// @Failure 422 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/transactions [post]
func (h *Handler) create(c *gin.Context) {
	t, ok := bindInput(c)
	if !ok {
		return
	}
	if err := h.store.Create(c.Request.Context(), t); err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusCreated, t)
}

// update godoc
// @Summary Substitui um lançamento
// @Tags transactions
// @Accept json
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Param body body Input true "Dados da requisição"
// @Success 200 {object} Transaction
// @Failure 400 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 422 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/transactions/{id} [put]
func (h *Handler) update(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	t, ok := bindInput(c)
	if !ok {
		return
	}
	if t.PairedTransactionID != nil && *t.PairedTransactionID == id {
		c.JSON(http.StatusBadRequest, gin.H{"error": "um lançamento não pode ser par dele mesmo"})
		return
	}
	t.ID = id
	if err := h.store.Update(c.Request.Context(), t); err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, t)
}

// delete godoc
// @Summary Exclui um lançamento
// @Tags transactions
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Success 204 "Sem conteúdo"
// @Failure 400 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/transactions/{id} [delete]
func (h *Handler) delete(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.store.Delete(c.Request.Context(), id); err != nil {
		writeError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func bindInput(c *gin.Context) (*Transaction, bool) {
	var in Input
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return nil, false
	}
	if !amountPattern.MatchString(in.Amount) || strings.Trim(in.Amount, "0.") == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "valor inválido: use um número positivo com até 2 casas decimais"})
		return nil, false
	}
	date, err := time.Parse(dateLayout, in.Date)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "data inválida: use o formato aaaa-mm-dd"})
		return nil, false
	}
	return &Transaction{
		AccountID:           in.AccountID,
		PairedTransactionID: in.PairedTransactionID,
		Status:              in.Status,
		Amount:              in.Amount,
		Date:                date,
		Type:                in.Type,
		Notes:               strings.TrimSpace(in.Notes),
		CategoryID:          in.CategoryID,
		BudgetID:            in.BudgetID,
	}, true
}

func parseFilter(c *gin.Context) (Filter, bool) {
	var f Filter
	ids := map[string]*int64{"accountId": &f.AccountID, "categoryId": &f.CategoryID, "budgetId": &f.BudgetID}
	for key, dst := range ids {
		raw := c.Query(key)
		if raw == "" {
			continue
		}
		id, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || id <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": key + " inválido"})
			return f, false
		}
		*dst = id
	}
	dates := map[string]**time.Time{"from": &f.From, "to": &f.To}
	for key, dst := range dates {
		raw := c.Query(key)
		if raw == "" {
			continue
		}
		d, err := time.Parse(dateLayout, raw)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": key + " inválido: use o formato aaaa-mm-dd"})
			return f, false
		}
		*dst = &d
	}
	f.Type = c.Query("type")
	f.Status = c.Query("status")
	return f, true
}

func parseID(c *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id inválido"})
		return 0, false
	}
	return id, true
}

func writeError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
	case errors.Is(err, ErrInvalidReference):
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": err.Error()})
	default:
		log.Printf("transaction: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "erro interno do servidor"})
	}
}
