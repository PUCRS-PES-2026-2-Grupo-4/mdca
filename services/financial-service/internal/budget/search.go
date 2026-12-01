package budget

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

// search is GET /budgets/search (contract 1.4): every budget matching the
// filters, each with its card derived from the project's transactions inside
// the period window around the reference month (mock: handlers/orcamentos.ts).
// @Summary Busca os cards de orçamento da tela
// @Description Cards derivados (realizado, planejado, disponível etc.) na janela do período em torno do mês.
// @Tags budgets
// @Produce json
// @Param month query string false "Mês de referência (yyyy-mm, padrão: mês atual)"
// @Param projectId query string false "IDs de projeto separados por vírgula"
// @Param period query string false "Períodos separados por vírgula (Mensal,Semestral,Anual)"
// @Param overLimit query string false "true: só os acima do limite" Enums(true,false)
// @Success 200 {object} finance.BudgetSearchResponseDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/budgets/search [get]
func (h *Handler) search(c *gin.Context) {
	month, ok := parseMonth(c)
	if !ok {
		return
	}
	projectIDs, ok := parseProjectFilter(c)
	if !ok {
		return
	}
	periods, ok := parsePeriodFilter(c)
	if !ok {
		return
	}
	overLimitOnly, ok := parseOverLimitFilter(c)
	if !ok {
		return
	}

	ctx := c.Request.Context()
	budgets, err := h.store.List(ctx, Filter{ProjectIDs: projectIDs, Periods: periods})
	if err != nil {
		writeError(c, err)
		return
	}

	cards := make([]finance.BudgetCardDTO, 0, len(budgets))
	if len(budgets) > 0 {
		rows, err := h.txs.ListByProjects(ctx, projectIDsOf(budgets))
		if err != nil {
			writeError(c, err)
			return
		}
		for i := range budgets {
			card, err := h.card(ctx, &budgets[i], month, rows)
			if err != nil {
				writeError(c, err)
				return
			}
			if overLimitOnly && !card.OverLimit {
				continue
			}
			cards = append(cards, card)
		}
	}
	c.JSON(http.StatusOK, finance.BudgetSearchResponseDTO{Month: month, Budgets: cards})
}

// writeCard answers a write with the card for the current month — the shape
// contract 2.2 mandates instead of the raw model (mock: paraBudget +
// mesCorrente).
func (h *Handler) writeCard(c *gin.Context, status int, b *Budget) {
	ctx := c.Request.Context()
	rows, err := h.txs.ListByProjects(ctx, []int64{b.ProjectID})
	if err != nil {
		writeError(c, err)
		return
	}
	card, err := h.card(ctx, b, date.Today().Month(), rows)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(status, card)
}

// card builds the derived budget card (contract 1.4; mock: paraBudget). rows
// may hold transactions from several projects: only b's own count, and only
// those inside the period window around month.
func (h *Handler) card(ctx context.Context, b *Budget, month string, rows []finance.TxRow) (finance.BudgetCardDTO, error) {
	amountCents, err := finance.ParseCents(b.Amount)
	if err != nil {
		return finance.BudgetCardDTO{}, err
	}
	from, to, err := finance.JanelaOrcamento(b.Period, month)
	if err != nil {
		return finance.BudgetCardDTO{}, err
	}
	var own []finance.TxRow
	for _, row := range rows {
		if row.ProjectID == b.ProjectID {
			own = append(own, row)
		}
	}
	usage := finance.CalcularUso(own, from, to)
	return finance.BudgetCardDTO{
		ID:          b.ID,
		ProjectID:   b.ProjectID,
		ProjectName: h.projects.ResolveName(ctx, b.ProjectID),
		Period:      b.Period,
		Amount:      finance.FormatCents(amountCents),
		Realized:    finance.FormatCents(usage.Realized),
		Planned:     finance.FormatCents(usage.Planned),
		Available:   finance.FormatCents(amountCents - usage.Realized),
		Income:      finance.FormatCents(usage.Income),
		Expenses:    finance.FormatCents(usage.Realized),
		Balance:     finance.FormatCents(usage.Income - usage.Realized),
		OverLimit:   usage.Realized > amountCents,
	}, nil
}

// projectIDsOf returns the distinct project ids of the budgets, in listing
// order, so the transactions are read in a single round trip.
func projectIDsOf(budgets []Budget) []int64 {
	seen := make(map[int64]bool, len(budgets))
	ids := make([]int64, 0, len(budgets))
	for _, b := range budgets {
		if !seen[b.ProjectID] {
			seen[b.ProjectID] = true
			ids = append(ids, b.ProjectID)
		}
	}
	return ids
}

// parseMonth reads ?month (default: the server's current month). Presence is
// checked on the raw query because the mock rejects a present-but-empty value.
func parseMonth(c *gin.Context) (string, bool) {
	values, present := c.Request.URL.Query()["month"]
	if !present || len(values) == 0 {
		return date.Today().Month(), true
	}
	raw := values[0]
	if raw == "" {
		writeBadRequest(c, `month inválido: "". Use yyyy-mm.`)
		return "", false
	}
	if err := finance.ValidarMes("month", raw); err != nil {
		writeBadRequest(c, err.Error())
		return "", false
	}
	return raw, true
}

// parseProjectFilter reads the comma-separated ?projectId list.
func parseProjectFilter(c *gin.Context) ([]int64, bool) {
	values := finance.Lista(c.Query("projectId"))
	if err := finance.ValidarIds("projectId", values); err != nil {
		writeBadRequest(c, err.Error())
		return nil, false
	}
	return finance.IDsFrom(values), true
}

// parsePeriodFilter reads the comma-separated ?period list (Mensal|Semestral|Anual).
func parsePeriodFilter(c *gin.Context) ([]string, bool) {
	values := finance.Lista(c.Query("period"))
	allowed := []string{finance.PeriodMensal, finance.PeriodSemestral, finance.PeriodAnual}
	if err := finance.ValidarEnum("period", values, allowed); err != nil {
		writeBadRequest(c, err.Error())
		return nil, false
	}
	return values, true
}

// parseOverLimitFilter mirrors the mock (`const [acimaDoLimite] = listaDe(...)`):
// the first value decides — "true" narrows to cards above their limit,
// "false"/absent keeps everything — and any other value is a 400.
func parseOverLimitFilter(c *gin.Context) (bool, bool) {
	values := finance.Lista(c.Query("overLimit"))
	if err := finance.ValidarEnum("overLimit", values, []string{"true", "false"}); err != nil {
		writeBadRequest(c, err.Error())
		return false, false
	}
	return len(values) > 0 && values[0] == "true", true
}
