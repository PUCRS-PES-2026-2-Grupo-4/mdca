package budget

import (
	"errors"
	"log"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

// amountPattern matches a non-negative NUMERIC(14, 2) value, e.g. "0", "40000" or "40000.50".
// Unlike transactions, budgets accept zero: the schema checks amount >= 0.
var amountPattern = regexp.MustCompile(`^\d{1,12}(\.\d{1,2})?$`)

var validPeriods = map[string]bool{"Mensal": true, "Semestral": true, "Anual": true}

// Input is the request body accepted when creating or updating a budget.
type Input struct {
	ProjectID int64  `json:"projectId" binding:"required,gt=0"`
	AccountID *int64 `json:"accountId" binding:"omitempty,gt=0"`
	Amount    string `json:"amount" binding:"required"`
	Period    string `json:"period" binding:"required,oneof=Mensal Semestral Anual"`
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
	store Store
}

func NewHandler(store Store) *Handler {
	return &Handler{store: store}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	g := rg.Group("/budgets")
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
	in, ok := bindInput(c)
	if !ok {
		return
	}
	b := &Budget{ProjectID: in.ProjectID, AccountID: in.AccountID, Amount: in.Amount, Period: in.Period}
	if err := h.store.Create(c.Request.Context(), b); err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusCreated, b)
}

func (h *Handler) update(c *gin.Context) {
	id, ok := parseID(c, "id")
	if !ok {
		return
	}
	in, ok := bindInput(c)
	if !ok {
		return
	}
	b := &Budget{ID: id, ProjectID: in.ProjectID, AccountID: in.AccountID, Amount: in.Amount, Period: in.Period}
	if err := h.store.Update(c.Request.Context(), b); err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, b)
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

func bindInput(c *gin.Context) (Input, bool) {
	var in Input
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return in, false
	}
	if !validAmount(c, in.Amount) {
		return in, false
	}
	return in, true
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

func writeError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound), errors.Is(err, ErrItemNotFound):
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
