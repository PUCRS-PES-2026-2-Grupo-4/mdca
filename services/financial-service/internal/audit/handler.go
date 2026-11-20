// Package audit serves the Auditoria page: GET /audit-log/search over the
// shared audit_log table that the audit_log_capture_v1 trigger fills.
package audit

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
)

var actions = []string{"criado", "editado", "cancelado", "reativado", "excluido", "restaurado", "pago"}

var domains = []string{"financeiro", "gestao"}

// ProjectNames is satisfied by *management.Resolver.
type ProjectNames interface {
	Names(ctx context.Context) map[int64]string
}

type ErrorResponse struct {
	Error string `json:"error"`
}

type UserDTO struct {
	ID    *int64 `json:"id"`
	Name  string `json:"name"`
	Email string `json:"email"`
}

type TransactionRefDTO struct {
	ID          int64  `json:"id"`
	Description string `json:"description"`
	Deleted     bool   `json:"deleted"`
}

// EntityDTO is an addition to contract 1.7: what the entry is about, for
// domains whose entities are not transactions (gestão keys are cpf/cnpj).
type EntityDTO struct {
	Domain string  `json:"domain"`
	Type   string  `json:"type"`
	ID     *string `json:"id"`
}

type EntryDTO struct {
	ID          int64             `json:"id"`
	At          string            `json:"at"`
	User        UserDTO           `json:"user"`
	Action      string            `json:"action"`
	Transaction TransactionRefDTO `json:"transaction"`
	Entity      EntityDTO         `json:"entity"`
	Reason      *string           `json:"reason"`
	Changes     []Change          `json:"changes"`
}

type SearchResponseDTO struct {
	Entries []EntryDTO     `json:"entries"`
	Count   int            `json:"count"`
	Totals  map[string]int `json:"totals"`
}

type Handler struct {
	store    Store
	projects ProjectNames
	location *time.Location
}

func NewHandler(store Store, projects ProjectNames) *Handler {
	location, err := time.LoadLocation("America/Sao_Paulo")
	if err != nil {
		location = time.Local
	}
	return &Handler{store: store, projects: projects, location: location}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.GET("/audit-log/search", h.search)
}

// search godoc
// @Summary Busca no log de auditoria
// @Description Mais recente primeiro. totals conta por ação com os outros filtros (ignora action).
// @Tags audit
// @Produce json
// @Param action query string false "Ações separadas por vírgula (criado,editado,cancelado,reativado,excluido,restaurado,pago)"
// @Param from query string false "yyyy-mm-dd, inclusivo"
// @Param to query string false "yyyy-mm-dd, inclusivo"
// @Param search query string false "Na descrição e no usuário, sem diferenciar maiúsculas e acentos"
// @Param domain query string false "financeiro (padrão) ou gestao"
// @Success 200 {object} SearchResponseDTO
// @Failure 400 {object} ErrorResponse
// @Failure 500 {object} ErrorResponse
// @Router /api/v1/audit-log/search [get]
func (h *Handler) search(c *gin.Context) {
	ctx := c.Request.Context()
	wanted := finance.Lista(c.Query("action"))
	filter := Filter{Domain: c.DefaultQuery("domain", "financeiro"), From: c.Query("from"), To: c.Query("to")}
	for _, err := range []error{
		finance.ValidarEnum("action", wanted, actions),
		finance.ValidarEnum("domain", []string{filter.Domain}, domains),
		finance.ValidarData("from", filter.From),
		finance.ValidarData("to", filter.To),
	} {
		if err != nil {
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: err.Error()})
			return
		}
	}
	search := finance.Normalizar(strings.TrimSpace(c.Query("search")))

	rows, err := h.store.Search(ctx, filter)
	if err != nil {
		log.Printf("audit search: %v", err)
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "erro ao buscar o log de auditoria"})
		return
	}
	entries, err := h.entries(ctx, filter.Domain, rows)
	if err != nil {
		log.Printf("audit search: %v", err)
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "erro ao buscar o log de auditoria"})
		return
	}

	totals := make(map[string]int, len(actions))
	for _, action := range actions {
		totals[action] = 0
	}
	matched := []EntryDTO{}
	for _, entry := range entries {
		if search != "" && !strings.Contains(
			finance.Normalizar(entry.Transaction.Description+" "+entry.User.Name+" "+entry.User.Email), search) {
			continue
		}
		totals[entry.Action]++
		if len(wanted) == 0 || contains(wanted, entry.Action) {
			matched = append(matched, entry)
		}
	}
	c.JSON(http.StatusOK, SearchResponseDTO{Entries: matched, Count: len(matched), Totals: totals})
}

// entries turns rows into the contract shape. Every action carries its
// field diff: criado is "— → value", excluido "value → —", and pago, whose
// pending row is consumed by the payment, shows the status it was paid from.
// An editado whose visible fields did not change (e.g. a budget delete
// nulling budget_id) is dropped.
func (h *Handler) entries(ctx context.Context, domain string, rows []Row) ([]EntryDTO, error) {
	type images struct{ before, after snapshot }
	parsed := make([]images, len(rows))
	var all []snapshot
	for i, row := range rows {
		before, after := parseSnapshot(row.Before), parseSnapshot(row.After)
		if row.Action == "pago" && after == nil && before != nil {
			after = paidImage(before)
		}
		parsed[i] = images{before, after}
		all = append(all, before, after)
	}

	var refs Refs
	if domain == "financeiro" && len(all) > 0 {
		categories, accounts, partners := referencedIDs(all...)
		if len(categories)+len(accounts)+len(partners) > 0 {
			var err error
			refs, err = h.store.Refs(ctx, categories, accounts, partners)
			if err != nil {
				return nil, err
			}
		}
		if len(accounts) > 0 && h.projects != nil {
			refs.Projects = h.projects.Names(ctx)
		}
	}

	out := make([]EntryDTO, 0, len(rows))
	for i, row := range rows {
		var changes []Change
		if row.EntityType == "transaction" {
			changes = TransactionChanges(parsed[i].before, parsed[i].after, refs)
		} else {
			changes = GenericChanges(parsed[i].before, parsed[i].after)
		}
		if row.Action == "editado" && len(changes) == 0 {
			continue
		}
		var transactionID int64
		if row.EntityID != nil {
			transactionID, _ = strconv.ParseInt(*row.EntityID, 10, 64)
		}
		out = append(out, EntryDTO{
			ID: row.Seq,
			At: row.CreatedAt.In(h.location).Format(time.RFC3339),
			User: UserDTO{
				ID:    row.ActorID,
				Name:  deref(row.ActorName),
				Email: deref(row.ActorEmail),
			},
			Action: row.Action,
			Transaction: TransactionRefDTO{
				ID:          transactionID,
				Description: deref(row.Description),
				Deleted:     row.Deleted,
			},
			Entity:  EntityDTO{Domain: domain, Type: row.EntityType, ID: row.EntityID},
			Reason:  row.Reason,
			Changes: changes,
		})
	}
	return out, nil
}

// paidImage is the pending row as it would read once paid: only the status
// moves, so the diff says "status: pendente → pago" instead of a deletion.
func paidImage(before snapshot) snapshot {
	after := make(snapshot, len(before))
	for column, value := range before {
		after[column] = value
	}
	after["status"] = json.RawMessage(`"pago"`)
	return after
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func contains(values []string, value string) bool {
	for _, v := range values {
		if v == value {
			return true
		}
	}
	return false
}
