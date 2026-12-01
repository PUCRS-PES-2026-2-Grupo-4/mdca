package transaction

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
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/audit"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/auth"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

// ProjectResolver validates projectId inputs and supplies the display names
// of every project in one call. It is satisfied by *management.Resolver.
type ProjectResolver interface {
	Exists(ctx context.Context, id int64) (bool, error)
	Names(ctx context.Context) map[int64]string
}

// errNotPending is the payment race: another request paid or cancelled the
// row between the check and the transaction.
var errNotPending = errors.New("lançamento não está pendente")

type Handler struct {
	store    Store
	projects ProjectResolver
}

// NewHandler wires the transaction routes. projects validates projectId
// inputs and decorates responses with project names.
func NewHandler(store Store, projects ProjectResolver) *Handler {
	return &Handler{store: store, projects: projects}
}

// RegisterRoutes mounts every /transactions route. The static siblings
// (search, pending/…) are registered before /:id — gin supports both
// (internal/platform/http/router_test.go).
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	g := rg.Group("/transactions")
	g.GET("/search", h.search)
	g.GET("/pending/search", h.pendingSearch)
	g.POST("/pending/export.ics", h.exportICS)
	g.POST("/export", h.export)
	g.GET("", h.list)
	g.POST("", h.create)
	g.GET("/:id", h.get)
	g.PUT("/:id", h.update)
	g.DELETE("/:id", h.delete)
	g.POST("/:id/cancellation", h.cancel)
	g.DELETE("/:id/cancellation", h.reactivate)
	g.POST("/:id/payment", h.payment)
}

// list is GET /transactions: the plain array route, enriched with the same
// detail shape the search returns.
// @Summary Lista lançamentos
// @Tags transactions
// @Produce json
// @Param month query string false "Mês (yyyy-mm); from/to têm precedência"
// @Param from query string false "Data inicial (yyyy-mm-dd), inclusiva"
// @Param to query string false "Data final (yyyy-mm-dd), inclusiva"
// @Param type query string false "Tipos separados por vírgula (entrada,saida,planejado)"
// @Param status query string false "Status separados por vírgula (pago,pendente,cancelado)"
// @Param categoryId query string false "IDs de categoria separados por vírgula"
// @Param projectId query string false "IDs de projeto separados por vírgula"
// @Param accountId query string false "IDs de conta separados por vírgula"
// @Param budgetId query string false "IDs de orçamento separados por vírgula"
// @Success 200 {array} finance.TransactionDetailDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions [get]
func (h *Handler) list(c *gin.Context) {
	filter, _, ok := parseFilter(c)
	if !ok {
		return
	}
	rows, err := h.store.List(c.Request.Context(), filter)
	if err != nil {
		writeError(c, err)
		return
	}
	details, err := h.details(c.Request.Context(), rows)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, details)
}

// get is GET /transactions/{id}.
// @Summary Busca um lançamento
// @Tags transactions
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Success 200 {object} finance.TransactionDetailDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 404 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/{id} [get]
func (h *Handler) get(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	row, err := h.store.Get(c.Request.Context(), id)
	if err != nil {
		writeError(c, err)
		return
	}
	details, err := h.details(c.Request.Context(), []DetailRow{*row})
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, details[0])
}

// create is POST /transactions → 201 + TransactionDetail (contract 2.1).
// @Summary Cria um lançamento
// @Tags transactions
// @Accept json
// @Produce json
// @Param body body finance.TransactionInputDTO true "Dados da requisição"
// @Success 201 {object} finance.TransactionDetailDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 422 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions [post]
func (h *Handler) create(c *gin.Context) {
	in, ok := h.readInput(c)
	if !ok {
		return
	}
	transaction := &Transaction{}
	in.applyTo(transaction)
	err := h.audited(c, audit.Context{Action: audit.ActionCreated}, func(store Store) error {
		return store.Create(c.Request.Context(), transaction)
	})
	if err != nil {
		writeError(c, err)
		return
	}
	h.writeDetail(c, http.StatusCreated, transaction.ID)
}

// update is PUT /transactions/{id}. The mock checks the row before the
// body: unknown id is a 404 even when the payload is malformed, and a
// cancelled row is a 409 no matter what.
// @Summary Substitui um lançamento
// @Tags transactions
// @Accept json
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Param body body finance.TransactionInputDTO true "Dados da requisição"
// @Success 200 {object} finance.TransactionDetailDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 404 {object} finance.ErrorResponse
// @Failure 409 {object} finance.ErrorResponse "Lançamento cancelado"
// @Failure 422 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/{id} [put]
func (h *Handler) update(c *gin.Context) {
	ctx := c.Request.Context()
	id, ok := parseID(c)
	if !ok {
		return
	}
	existing, err := h.store.Get(ctx, id)
	if err != nil {
		writeError(c, err)
		return
	}
	if existing.Status == finance.StatusCancelado {
		c.JSON(http.StatusConflict, gin.H{"error": msgTxCancelledEdit})
		return
	}
	in, ok := h.readInput(c)
	if !ok {
		return
	}
	updated := existing.Transaction
	in.applyTo(&updated)
	updated.ID = id
	if updated.PairedTransactionID != nil && *updated.PairedTransactionID == id {
		c.JSON(http.StatusBadRequest, gin.H{"error": "um lançamento não pode ser par dele mesmo"})
		return
	}
	err = h.audited(c, audit.Context{Action: audit.ActionEdited, EntityID: id}, func(store Store) error {
		return store.Update(ctx, &updated)
	})
	if err != nil {
		writeError(c, err)
		return
	}
	h.writeDetail(c, http.StatusOK, id)
}

// delete is DELETE /transactions/{id}?reason= — the reason goes to the audit
// log. The delete is still hard; soft delete + restore is a follow-up: it
// becomes an UPDATE of deleted_at under the same audit context.
// @Summary Exclui um lançamento
// @Tags transactions
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Param reason query string true "Motivo da exclusão (vai para o log de auditoria)"
// @Success 204 "Sem conteúdo"
// @Failure 400 {object} finance.ErrorResponse
// @Failure 404 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/{id} [delete]
func (h *Handler) delete(c *gin.Context) {
	ctx := c.Request.Context()
	id, ok := parseID(c)
	if !ok {
		return
	}
	if _, err := h.store.Get(ctx, id); err != nil {
		writeError(c, err)
		return
	}
	reason, ok := motivoObrigatorio(c.Query("reason"))
	if !ok {
		writeBadRequest(c, msgDeleteReasonReq)
		return
	}
	err := h.audited(c, audit.Context{Action: audit.ActionDeleted, Reason: reason, EntityID: id}, func(store Store) error {
		return store.Delete(ctx, id)
	})
	if err != nil {
		writeError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

// cancel is POST /transactions/{id}/cancellation → status cancelado plus
// the stored reason (contract 2.1).
// @Summary Cancela um lançamento
// @Tags transactions
// @Accept json
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Param body body finance.CancellationInputDTO true "Motivo do cancelamento"
// @Success 200 {object} finance.TransactionDetailDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 404 {object} finance.ErrorResponse
// @Failure 409 {object} finance.ErrorResponse "Já cancelado"
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/{id}/cancellation [post]
func (h *Handler) cancel(c *gin.Context) {
	ctx := c.Request.Context()
	id, ok := parseID(c)
	if !ok {
		return
	}
	row, err := h.store.Get(ctx, id)
	if err != nil {
		writeError(c, err)
		return
	}
	if row.Status == finance.StatusCancelado {
		c.JSON(http.StatusConflict, gin.H{"error": msgCancelAlready})
		return
	}
	reason, ok := motivoObrigatorio(bodyStringField(c, "reason"))
	if !ok {
		writeBadRequest(c, msgDeleteReasonReq)
		return
	}
	updated := row.Transaction
	updated.Status = finance.StatusCancelado
	updated.CancelReason = &reason
	err = h.audited(c, audit.Context{Action: audit.ActionCancelled, Reason: reason, EntityID: id}, func(store Store) error {
		return store.Update(ctx, &updated)
	})
	if err != nil {
		writeError(c, err)
		return
	}
	h.writeDetail(c, http.StatusOK, id)
}

// reactivate is DELETE /transactions/{id}/cancellation: back to pendente
// with the reason cleared (contract 2.1).
// @Summary Reativa um lançamento cancelado
// @Tags transactions
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Success 200 {object} finance.TransactionDetailDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 404 {object} finance.ErrorResponse
// @Failure 409 {object} finance.ErrorResponse "Não está cancelado"
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/{id}/cancellation [delete]
func (h *Handler) reactivate(c *gin.Context) {
	ctx := c.Request.Context()
	id, ok := parseID(c)
	if !ok {
		return
	}
	row, err := h.store.Get(ctx, id)
	if err != nil {
		writeError(c, err)
		return
	}
	if row.Status != finance.StatusCancelado {
		c.JSON(http.StatusConflict, gin.H{"error": msgReactivateNot})
		return
	}
	updated := row.Transaction
	updated.Status = finance.StatusPendente
	updated.CancelReason = nil
	err = h.audited(c, audit.Context{Action: audit.ActionReactivated, EntityID: id}, func(store Store) error {
		return store.Update(ctx, &updated)
	})
	if err != nil {
		writeError(c, err)
		return
	}
	h.writeDetail(c, http.StatusOK, id)
}

// payment is POST /transactions/{id}/payment (contract 2.1): it does not
// flip the status — a paid transaction is born from the pending item, which
// either advances to its next occurrence or is consumed (with its
// attachments re-pointed). The whole read-modify-write runs inside one
// store-level transaction.
// @Summary Registra o pagamento de um lançamento pendente
// @Description Cria o lançamento pago; o pendente avança para a próxima ocorrência (pending) ou é consumido (pending null).
// @Tags transactions
// @Accept json
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Param body body finance.PaymentInputDTO false "Data do pagamento (padrão: hoje)"
// @Success 200 {object} finance.PaymentResponseDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 404 {object} finance.ErrorResponse
// @Failure 409 {object} finance.ErrorResponse "Só pendentes podem ser pagos"
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/{id}/payment [post]
func (h *Handler) payment(c *gin.Context) {
	ctx := c.Request.Context()
	id, ok := parseID(c)
	if !ok {
		return
	}
	pending, err := h.store.Get(ctx, id)
	if err != nil {
		writeError(c, err)
		return
	}
	if pending.Status != finance.StatusPendente {
		c.JSON(http.StatusConflict, gin.H{"error": msgPayOnlyPending})
		return
	}
	paidDate, ok := paymentDate(c)
	if !ok {
		return
	}

	var paidID int64
	var advanced bool
	// pago belongs to the pending item; the transaction born from it is
	// recorded as criado (it is not the named entity).
	err = h.audited(c, audit.Context{Action: audit.ActionPaid, EntityID: id}, func(store Store) error {
		locked, err := store.GetForUpdate(ctx, id)
		if err != nil {
			return err
		}
		if locked.Status != finance.StatusPendente {
			return errNotPending
		}
		paid := locked.Transaction
		paid.ID = 0
		paid.Status = finance.StatusPago
		paid.Date = paidDate
		if paid.Type == finance.TypePlanejado {
			paid.Type = finance.TypeSaida
		}
		paid.CancelReason = nil
		if err := store.Create(ctx, &paid); err != nil {
			return err
		}
		paidID = paid.ID

		next, found := finance.ProximaOcorrencia(toTxRow(locked.Transaction))
		if !found {
			// Consumed: the files of the pending item belong to the
			// transaction that replaces it.
			if err := store.ReassignAttachments(ctx, locked.ID, paid.ID); err != nil {
				return err
			}
			return store.Delete(ctx, locked.ID)
		}
		nextDate, err := date.Parse(next.Date)
		if err != nil {
			return err
		}
		advanced = true
		locked.Date = nextDate
		setRecurrence(&locked.Transaction, next.Recurrence)
		return store.Update(ctx, &locked.Transaction)
	})
	if err != nil {
		writeError(c, err)
		return
	}

	paidRow, err := h.store.Get(ctx, paidID)
	if err != nil {
		writeError(c, err)
		return
	}
	details, err := h.details(ctx, []DetailRow{*paidRow})
	if err != nil {
		writeError(c, err)
		return
	}
	response := finance.PaymentResponseDTO{Transaction: details[0]}
	if advanced {
		remaining, err := h.store.Get(ctx, id)
		if err != nil {
			writeError(c, err)
			return
		}
		remainingDetails, err := h.details(ctx, []DetailRow{*remaining})
		if err != nil {
			writeError(c, err)
			return
		}
		response.Pending = &remainingDetails[0]
	}
	c.JSON(http.StatusOK, response)
}

// audited runs fn inside one database transaction, after telling the audit
// trigger who is writing (the token's user) and why.
func (h *Handler) audited(c *gin.Context, a audit.Context, fn func(Store) error) error {
	if user, ok := auth.CurrentUser(c); ok {
		a.Actor = &user
	}
	ctx := c.Request.Context()
	return h.store.Transaction(ctx, func(store Store) error {
		if err := store.SetAudit(ctx, a); err != nil {
			return err
		}
		return fn(store)
	})
}

// writeDetail reloads the row (so joins, attachments and project names are
// in place) and answers with a TransactionDetail.
func (h *Handler) writeDetail(c *gin.Context, status int, id int64) {
	row, err := h.store.Get(c.Request.Context(), id)
	if err != nil {
		writeError(c, err)
		return
	}
	details, err := h.details(c.Request.Context(), []DetailRow{*row})
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(status, details[0])
}

// details turns joined rows into the TransactionDetail list (contract 1.2):
// project names in one call, attachments in one query.
func (h *Handler) details(ctx context.Context, rows []DetailRow) ([]finance.TransactionDetailDTO, error) {
	transactionIDs := make([]int64, 0, len(rows))
	for _, row := range rows {
		transactionIDs = append(transactionIDs, row.ID)
	}
	attachments, err := h.store.Attachments(ctx, transactionIDs)
	if err != nil {
		return nil, err
	}
	names := h.projectNames(ctx, projectIDsOf(rows))
	details := make([]finance.TransactionDetailDTO, len(rows))
	for i, row := range rows {
		details[i] = detailOf(row, attachments[row.ID], names[row.ProjectID])
	}
	return details, nil
}

// summaries turns joined rows into the TransactionSummary list used by the
// Pendências groups and, through details, by every detail response.
func (h *Handler) summaries(ctx context.Context, rows []DetailRow) []finance.TransactionSummaryDTO {
	names := h.projectNames(ctx, projectIDsOf(rows))
	summaries := make([]finance.TransactionSummaryDTO, len(rows))
	for i, row := range rows {
		summaries[i] = summaryOf(row, names[row.ProjectID])
	}
	return summaries
}

// projectNames resolves every distinct project id of a response ("" on
// management outage — plan decision).
func (h *Handler) projectNames(ctx context.Context, projectIDs []int64) map[int64]string {
	names := make(map[int64]string, len(projectIDs))
	if len(projectIDs) == 0 {
		return names
	}
	resolved := h.projects.Names(ctx)
	for _, id := range projectIDs {
		names[id] = resolved[id]
	}
	return names
}

func projectIDsOf(rows []DetailRow) []int64 {
	seen := make(map[int64]bool, len(rows))
	ids := make([]int64, 0, len(rows))
	for _, row := range rows {
		if !seen[row.ProjectID] {
			seen[row.ProjectID] = true
			ids = append(ids, row.ProjectID)
		}
	}
	return ids
}

func detailOf(row DetailRow, attachments []finance.AttachmentDTO, projectName string) finance.TransactionDetailDTO {
	if attachments == nil {
		attachments = []finance.AttachmentDTO{}
	}
	var partnerName *string
	if row.PartnerID != nil {
		name := ""
		if row.PartnerName != nil {
			name = *row.PartnerName
		}
		partnerName = &name
	}
	return finance.TransactionDetailDTO{
		TransactionSummaryDTO: summaryOf(row, projectName),
		PartnerID:             row.PartnerID,
		PartnerName:           partnerName,
		Notes:                 row.Notes,
		Attachments:           attachments,
		Recurrence:            recurrenceDTO(row.ToRecurrence()),
	}
}

func summaryOf(row DetailRow, projectName string) finance.TransactionSummaryDTO {
	return finance.TransactionSummaryDTO{
		ID:           row.ID,
		Description:  row.Description,
		Type:         row.Type,
		Status:       row.Status,
		Amount:       formatAmount(row.Amount),
		Date:         row.Date.String(),
		CategoryID:   row.CategoryID,
		CategoryName: row.CategoryName,
		ProjectID:    row.ProjectID,
		ProjectName:  projectName,
		AccountID:    row.AccountID,
		AccountName:  row.AccountName,
		Recurring:    row.ToRecurrence() != nil,
		CancelReason: row.CancelReason,
	}
}

func recurrenceDTO(recurrence *finance.Recurrence) *finance.RecurrenceDTO {
	if recurrence == nil {
		return nil
	}
	return &finance.RecurrenceDTO{
		Frequency: recurrence.Frequency,
		End: finance.RecurrenceEndDTO{
			Mode:  recurrence.EndMode,
			Value: recurrence.EndValue,
		},
	}
}

// formatAmount normalises a stored amount to the two-place decimal string
// the contract mandates ("250" → "250.00").
func formatAmount(value string) string {
	cents, err := finance.ParseCents(value)
	if err != nil {
		return value
	}
	return finance.FormatCents(cents)
}

func parseID(c *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		writeBadRequest(c, "id inválido")
		return 0, false
	}
	return id, true
}

// writeBadRequest answers with the {"error": "..."} envelope at 400. The
// messages are the mock's catalogue because the frontend surfaces them.
func writeBadRequest(c *gin.Context, message string) {
	c.JSON(http.StatusBadRequest, gin.H{"error": message})
}

func writeUnprocessable(c *gin.Context, label string, id int64) {
	c.JSON(http.StatusUnprocessableEntity, gin.H{"error": fmt.Sprintf("%s %d não existe.", label, id)})
}

func writeAccountOutsideProject(c *gin.Context, accountID, projectID int64) {
	c.JSON(http.StatusUnprocessableEntity, gin.H{"error": fmt.Sprintf("Conta %d não pertence ao projeto %d.", accountID, projectID)})
}

func writeError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": msgTxNotFound})
	case errors.Is(err, errNotPending):
		c.JSON(http.StatusConflict, gin.H{"error": msgPayOnlyPending})
	case errors.Is(err, ErrInvalidReference):
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": err.Error()})
	default:
		log.Printf("transaction: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "erro interno do servidor"})
	}
}

// trimSearch prepares the free-text query: trimmed first, then normalised,
// matching the mock's normalizar(parametros.get('search')).
func trimSearch(raw string) string {
	return finance.Normalizar(strings.TrimSpace(raw))
}
