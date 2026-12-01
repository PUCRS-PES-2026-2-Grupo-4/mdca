package transaction

import (
	"context"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

// pendingFilters is the shared input of GET /transactions/pending/search
// and POST /transactions/pending/export.ics (contract 1.3 and 2.4; mock:
// handlers/pendencias.ts lerFiltrosDePendencias).
type pendingFilters struct {
	period string
	scope  Filter
}

// pendingData is the shared computation: the scope rows feed the balances
// and the projection, the period rows feed the list, the total and the
// receivable/payable cards (mock: calculos/pendencias.ts calcularPendencias).
type pendingData struct {
	today    string
	scope    []finance.TxRow
	inPeriod []DetailRow
	period   []finance.TxRow
}

// pendingSearch is GET /transactions/pending/search (contract 1.3).
// @Summary Busca as pendências agrupadas por vencimento
// @Tags transactions
// @Produce json
// @Param period query string false "Período (padrão 30d)" Enums(atrasadas,hoje,7d,30d,todas)
// @Param projectId query string false "IDs de projeto separados por vírgula"
// @Param type query string false "Tipos separados por vírgula (entrada,saida,planejado)"
// @Param categoryId query string false "IDs de categoria separados por vírgula"
// @Success 200 {object} finance.PendingSearchResponseDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/pending/search [get]
func (h *Handler) pendingSearch(c *gin.Context) {
	filters, ok := parsePendingFilters(c)
	if !ok {
		return
	}
	data, ok := h.loadPending(c, filters)
	if !ok {
		return
	}
	ctx := c.Request.Context()

	var receivable, payable int64
	for _, row := range data.period {
		if row.Type == finance.TypeEntrada {
			receivable += row.AmountCents
			continue
		}
		payable += row.AmountCents
	}
	currentBalance := finance.SaldoPago(data.scope)

	summaries := h.summaries(ctx, data.inPeriod)
	summaryByID := make(map[int64]finance.TransactionSummaryDTO, len(summaries))
	for i, summary := range summaries {
		summaryByID[data.inPeriod[i].ID] = summary
	}

	c.JSON(http.StatusOK, finance.PendingSearchResponseDTO{
		Today:  data.today,
		Total:  len(data.inPeriod),
		Groups: pendingGroups(data, summaryByID),
		Metrics: finance.PendingMetricsDTO{
			CurrentBalance:      finance.FormatCents(currentBalance),
			Receivable:          finance.FormatCents(receivable),
			Payable:             finance.FormatCents(payable),
			ProjectedBalance30d: finance.FormatCents(finance.SaldoProjetado(data.scope, data.today, 30)),
		},
		Projection: milestones(finance.ProjecaoSaldo(data.scope, currentBalance, data.today)),
	})
}

// exportICS is POST /transactions/pending/export.ics (contract 2.4): exactly
// what the screen shows, as a downloadable calendar. The filters come in the
// query string, as in the search.
// @Summary Exporta as pendências como calendário (.ics)
// @Description Corpo vazio; os filtros vão na query, como na busca. Content-Disposition: attachment; filename="<hoje>-<período>-<projetos>.ics".
// @Tags transactions
// @Produce text/calendar
// @Param period query string false "Período (padrão 30d)" Enums(atrasadas,hoje,7d,30d,todas)
// @Param projectId query string false "IDs de projeto separados por vírgula"
// @Param type query string false "Tipos separados por vírgula (entrada,saida,planejado)"
// @Param categoryId query string false "IDs de categoria separados por vírgula"
// @Success 200 {file} file "Arquivo .ics"
// @Failure 400 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/pending/export.ics [post]
func (h *Handler) exportICS(c *gin.Context) {
	filters, ok := parsePendingFilters(c)
	if !ok {
		return
	}
	data, ok := h.loadPending(c, filters)
	if !ok {
		return
	}

	detailByID := make(map[int64]DetailRow, len(data.inPeriod))
	for _, row := range data.inPeriod {
		detailByID[row.ID] = row
	}
	names := h.projectNames(c.Request.Context(), projectIDsOf(data.inPeriod))

	events := []finance.IcsEvent{}
	for _, group := range finance.AgruparPendencias(data.period, data.today) {
		for _, row := range group.Items {
			detail := detailByID[row.ID]
			events = append(events, finance.IcsEvent{
				ID:           detail.ID,
				Date:         detail.Date.String(),
				Type:         detail.Type,
				Description:  detail.Description,
				AmountCents:  row.AmountCents,
				ProjectName:  names[detail.ProjectID],
				CategoryName: detail.CategoryName,
			})
		}
	}

	c.Header("Content-Disposition", `attachment; filename="`+h.icsFileName(c.Request.Context(), filters, data.today)+`"`)
	c.Data(http.StatusOK, "text/calendar; charset=utf-8", finance.GerarICS(events, data.today))
}

// icsFileName is <today>-<period>-<project slug>.ics, e.g.
// 2026-11-07-30d-all.ics: "all" without a project filter, otherwise the
// project-name slugs in filter order ("projeto-<id>" when the name is unknown).
func (h *Handler) icsFileName(ctx context.Context, filters pendingFilters, today string) string {
	projects := "all"
	if len(filters.scope.ProjectIDs) > 0 {
		names := h.projectNames(ctx, filters.scope.ProjectIDs)
		slugs := make([]string, 0, len(filters.scope.ProjectIDs))
		for _, id := range filters.scope.ProjectIDs {
			slug := finance.Slug(names[id])
			if slug == "" {
				slug = "projeto-" + strconv.FormatInt(id, 10)
			}
			slugs = append(slugs, slug)
		}
		projects = strings.Join(slugs, "-")
	}
	return today + "-" + filters.period + "-" + projects + ".ics"
}

// parsePendingFilters reads ?period (single value, default 30d) and the
// scope filters (projectId, type, categoryId), in the mock's order.
func parsePendingFilters(c *gin.Context) (pendingFilters, bool) {
	var filters pendingFilters

	periods := finance.Lista(c.Query("period"))
	if err := finance.ValidarEnum("period", periods, finance.PeriodosPermitidos); err != nil {
		writeBadRequest(c, err.Error())
		return filters, false
	}
	if len(periods) > 1 {
		writeBadRequest(c, "period aceita um valor só.")
		return filters, false
	}
	filters.period = finance.PeriodoTrintaDias
	if len(periods) == 1 {
		filters.period = periods[0]
	}

	projectIDs := finance.Lista(c.Query("projectId"))
	if err := finance.ValidarIds("projectId", projectIDs); err != nil {
		writeBadRequest(c, err.Error())
		return filters, false
	}
	types := finance.Lista(c.Query("type"))
	if err := finance.ValidarEnum("type", types, allowedTypes); err != nil {
		writeBadRequest(c, err.Error())
		return filters, false
	}
	categoryIDs := finance.Lista(c.Query("categoryId"))
	if err := finance.ValidarIds("categoryId", categoryIDs); err != nil {
		writeBadRequest(c, err.Error())
		return filters, false
	}

	filters.scope = Filter{
		ProjectIDs:  finance.IDsFrom(projectIDs),
		Types:       types,
		CategoryIDs: finance.IDsFrom(categoryIDs),
	}
	return filters, true
}

// loadPending reads the scoped transactions and splits them into the
// point-in-time scope set and the period window.
func (h *Handler) loadPending(c *gin.Context, filters pendingFilters) (*pendingData, bool) {
	rows, err := h.store.List(c.Request.Context(), filters.scope)
	if err != nil {
		writeError(c, err)
		return nil, false
	}
	data := &pendingData{today: date.Today().String()}
	for _, row := range rows {
		data.scope = append(data.scope, toTxRow(row.Transaction))
		if row.Status != finance.StatusPendente {
			continue
		}
		if !finance.NoPeriodo(row.Date.String(), filters.period, data.today) {
			continue
		}
		data.inPeriod = append(data.inPeriod, row)
		data.period = append(data.period, toTxRow(row.Transaction))
	}
	return data, true
}

// pendingGroups renders the due-date buckets with their summaries; the
// result is always a JSON array, even when empty.
func pendingGroups(data *pendingData, summaryByID map[int64]finance.TransactionSummaryDTO) []finance.PendingGroupDTO {
	groups := finance.AgruparPendencias(data.period, data.today)
	rendered := make([]finance.PendingGroupDTO, 0, len(groups))
	for _, group := range groups {
		items := make([]finance.TransactionSummaryDTO, 0, len(group.Items))
		for _, row := range group.Items {
			items = append(items, summaryByID[row.ID])
		}
		rendered = append(rendered, finance.PendingGroupDTO{Key: group.Key, Items: items})
	}
	return rendered
}

func milestones(projection []finance.Milestone) []finance.MilestoneDTO {
	rendered := make([]finance.MilestoneDTO, 0, len(projection))
	for _, point := range projection {
		rendered = append(rendered, finance.MilestoneDTO{
			Milestone: point.Milestone,
			Balance:   finance.FormatCents(point.Balance),
		})
	}
	return rendered
}
