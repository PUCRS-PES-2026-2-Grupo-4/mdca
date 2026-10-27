package budget

import (
	"context"
	"errors"
	"log"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
)

// amountPattern matches a non-negative NUMERIC(14, 2) value, e.g. "0", "40000" or "40000.50".
// Unlike transactions, budgets accept zero: the schema checks amount >= 0.
var amountPattern = regexp.MustCompile(`^\d{1,12}(\.\d{1,2})?$`)

var validPeriods = map[string]bool{"Mensal": true, "Semestral": true, "Anual": true}

// notFoundMessage is the 404 wording the frontend surfaces (mock:
// handlers/orcamentos.ts NAO_ENCONTRADO).
const notFoundMessage = "Orçamento não encontrado."

// TxReader supplies the transactions the derived budget cards are computed
// from. It is satisfied structurally by *transaction.Repository.
type TxReader interface {
	ListByProjects(ctx context.Context, projectIDs []int64) ([]finance.TxRow, error)
}

// Projects supplies project existence (input validation) and display names
// (cards and the 409 message). It is satisfied structurally by
// *management.Resolver.
type Projects interface {
	Exists(ctx context.Context, id int64) (bool, error)
	ResolveName(ctx context.Context, id int64) string
}

// ItemInput is the request body accepted when creating a budget item.
type ItemInput struct {
	CategoryID int64  `json:"categoryId" binding:"required,gt=0"`
	Amount     string `json:"amount" binding:"required"`
	Notes      string `json:"notes"`
}

// ItemUpdateInput is the request body accepted when updating a budget item;
// the category comes from the path, so it is not repeated in the body.
type ItemUpdateInput struct {
	Amount string `json:"amount" binding:"required"`
	Notes  string `json:"notes"`
}

type Handler struct {
	store    Store
	txs      TxReader
	projects Projects
}

// NewHandler wires the budget routes. txs feeds the derived cards
// (GET /budgets/search and the POST/PUT responses); projects validates the
// input and decorates the cards with the project name.
func NewHandler(store Store, txs TxReader, projects Projects) *Handler {
	return &Handler{store: store, txs: txs, projects: projects}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	g := rg.Group("/budgets")
	g.GET("/search", h.search)
	g.GET("", h.list)
	g.POST("", h.create)
	g.GET("/:id", h.get)
	g.PUT("/:id", h.update)
	g.DELETE("/:id", h.delete)

	items := g.Group("/:id/items")
	items.GET("", h.listItems)
	items.POST("", h.createItem)
	items.GET("/:categoryId", h.getItem)
	items.PUT("/:categoryId", h.updateItem)
	items.DELETE("/:categoryId", h.deleteItem)
}

func (h *Handler) list(c *gin.Context) {
	f, ok := parseFilter(c)
	if !ok {
		return
	}
	budgets, err := h.store.List(c.Request.Context(), f)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, budgets)
}

func (h *Handler) get(c *gin.Context) {
	id, ok := parseID(c, "id")
	if !ok {
		return
	}
	b, err := h.store.Get(c.Request.Context(), id)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, b)
}

func (h *Handler) create(c *gin.Context) {
	in, ok := h.readInput(c, 0)
	if !ok {
		return
	}
	// BudgetInput has no accountId, so a new budget stores NULL.
	b := &Budget{ProjectID: in.projectID, Amount: in.amount, Period: in.period}
	if err := h.store.Create(c.Request.Context(), b); err != nil {
		if errors.Is(err, ErrConflict) {
			h.writeConflict(c, in.projectID, in.period)
			return
		}
		writeError(c, err)
		return
	}
	h.writeCard(c, http.StatusCreated, b)
}

func (h *Handler) update(c *gin.Context) {
	ctx := c.Request.Context()
	id, ok := parseID(c, "id")
	if !ok {
		return
	}
	// The mock checks existence before touching the body: an unknown id is a
	// 404 even when the payload is malformed.
	existing, err := h.store.Get(ctx, id)
	if err != nil {
		writeError(c, err)
		return
	}
	in, ok := h.readInput(c, id)
	if !ok {
		return
	}
	b := &Budget{ID: id, ProjectID: in.projectID, AccountID: existing.AccountID, Amount: in.amount, Period: in.period}
	if err := h.store.Update(ctx, b); err != nil {
		if errors.Is(err, ErrConflict) {
			h.writeConflict(c, in.projectID, in.period)
			return
		}
		writeError(c, err)
		return
	}
	h.writeCard(c, http.StatusOK, b)
}

func (h *Handler) delete(c *gin.Context) {
	id, ok := parseID(c, "id")
	if !ok {
		return
	}
	if err := h.store.Delete(c.Request.Context(), id); err != nil {
		writeError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) listItems(c *gin.Context) {
	budgetID, ok := parseID(c, "id")
	if !ok {
		return
	}
	items, err := h.store.ListItems(c.Request.Context(), budgetID)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, items)
}

func (h *Handler) getItem(c *gin.Context) {
	budgetID, categoryID, ok := parseItemIDs(c)
	if !ok {
		return
	}
	item, err := h.store.GetItem(c.Request.Context(), budgetID, categoryID)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, item)
}

func (h *Handler) createItem(c *gin.Context) {
	budgetID, ok := parseID(c, "id")
	if !ok {
		return
	}
	var in ItemInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if !validAmount(c, in.Amount) {
		return
	}
	item := &Item{BudgetID: budgetID, CategoryID: in.CategoryID, Amount: in.Amount, Notes: strings.TrimSpace(in.Notes)}
	if err := h.store.CreateItem(c.Request.Context(), item); err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusCreated, item)
}

func (h *Handler) updateItem(c *gin.Context) {
	budgetID, categoryID, ok := parseItemIDs(c)
	if !ok {
		return
	}
	var in ItemUpdateInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if !validAmount(c, in.Amount) {
		return
	}
	item := &Item{BudgetID: budgetID, CategoryID: categoryID, Amount: in.Amount, Notes: strings.TrimSpace(in.Notes)}
	if err := h.store.UpdateItem(c.Request.Context(), item); err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, item)
}

func (h *Handler) deleteItem(c *gin.Context) {
	budgetID, categoryID, ok := parseItemIDs(c)
	if !ok {
		return
	}
	if err := h.store.DeleteItem(c.Request.Context(), budgetID, categoryID); err != nil {
		writeError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func parseFilter(c *gin.Context) (Filter, bool) {
	var f Filter
	ids := map[string]*int64{"projectId": &f.ProjectID, "accountId": &f.AccountID}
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
	if period := c.Query("period"); period != "" {
		if !validPeriods[period] {
			c.JSON(http.StatusBadRequest, gin.H{"error": "period inválido: use Mensal, Semestral ou Anual"})
			return f, false
		}
		f.Period = period
	}
	return f, true
}

func parseItemIDs(c *gin.Context) (int64, int64, bool) {
	budgetID, ok := parseID(c, "id")
	if !ok {
		return 0, 0, false
	}
	categoryID, ok := parseID(c, "categoryId")
	if !ok {
		return 0, 0, false
	}
	return budgetID, categoryID, true
}

func parseID(c *gin.Context, name string) (int64, bool) {
	id, err := strconv.ParseInt(c.Param(name), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": name + " inválido"})
		return 0, false
	}
	return id, true
}

func validAmount(c *gin.Context, amount string) bool {
	if !amountPattern.MatchString(amount) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "valor inválido: use um número não negativo com até 2 casas decimais"})
		return false
	}
	return true
}

// writeBadRequest answers with the {"error": "..."} envelope at 400. The
// messages are the mock's catalogue because the frontend surfaces them.
func writeBadRequest(c *gin.Context, message string) {
	c.JSON(http.StatusBadRequest, gin.H{"error": message})
}

func writeError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": notFoundMessage})
	case errors.Is(err, ErrItemNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
	case errors.Is(err, ErrConflict), errors.Is(err, ErrItemConflict):
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
	case errors.Is(err, ErrInvalidReference):
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": err.Error()})
	default:
		log.Printf("budget: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "erro interno do servidor"})
	}
}
