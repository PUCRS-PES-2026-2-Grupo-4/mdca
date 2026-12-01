package category

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

// Input is the request body accepted when creating or updating a category.
type Input struct {
	Name string  `json:"name" binding:"required,max=120"`
	Kind *string `json:"kind"`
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
	g := rg.Group("/categories")
	g.GET("", h.list)
	g.POST("", h.create)
	g.GET("/:id", h.get)
	g.PUT("/:id", h.update)
	g.DELETE("/:id", h.delete)
}

// list godoc
// @Summary Lista categorias
// @Tags categories
// @Produce json
// @Success 200 {array} Category
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/categories [get]
func (h *Handler) list(c *gin.Context) {
	categories, err := h.store.List(c.Request.Context())
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, categories)
}

// get godoc
// @Summary Busca uma categoria
// @Tags categories
// @Produce json
// @Param id path int true "ID da categoria" minimum(1)
// @Success 200 {object} Category
// @Failure 400 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/categories/{id} [get]
func (h *Handler) get(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	cat, err := h.store.Get(c.Request.Context(), id)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, cat)
}

// create godoc
// @Summary Cria uma categoria
// @Tags categories
// @Accept json
// @Produce json
// @Param body body Input true "Dados da requisição"
// @Success 201 {object} Category
// @Failure 400 {object} ErrorResponse
// @Failure 409 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/categories [post]
func (h *Handler) create(c *gin.Context) {
	in, ok := bindInput(c)
	if !ok {
		return
	}
	kind := "despesa"
	if in.Kind != nil {
		kind = *in.Kind
	}
	cat := &Category{Name: in.Name, Kind: kind}
	if err := h.store.Create(c.Request.Context(), cat); err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusCreated, cat)
}

// update godoc
// @Summary Atualiza uma categoria
// @Tags categories
// @Accept json
// @Produce json
// @Param id path int true "ID da categoria" minimum(1)
// @Param body body Input true "Dados da requisição"
// @Success 200 {object} Category
// @Failure 400 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 409 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/categories/{id} [put]
func (h *Handler) update(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	in, ok := bindInput(c)
	if !ok {
		return
	}
	cat := &Category{ID: id, Name: in.Name}
	if in.Kind != nil {
		cat.Kind = *in.Kind
	} else {
		existing, err := h.store.Get(c.Request.Context(), id)
		if err != nil {
			writeError(c, err)
			return
		}
		cat.Kind = existing.Kind
	}
	if err := h.store.Update(c.Request.Context(), cat); err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, cat)
}

// delete godoc
// @Summary Exclui uma categoria
// @Tags categories
// @Produce json
// @Param id path int true "ID da categoria" minimum(1)
// @Success 204 "Sem conteúdo"
// @Failure 400 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 409 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/categories/{id} [delete]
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

func bindInput(c *gin.Context) (Input, bool) {
	var in Input
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return in, false
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "o nome da categoria é obrigatório"})
		return in, false
	}
	if in.Kind != nil {
		kind := strings.TrimSpace(*in.Kind)
		if kind != "receita" && kind != "despesa" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Tipo inválido. Use receita, despesa."})
			return in, false
		}
		in.Kind = &kind
	}
	return in, true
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
	case errors.Is(err, ErrConflict), errors.Is(err, ErrInUse):
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
	default:
		log.Printf("category: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "erro interno do servidor"})
	}
}
