package transaction

import (
	"fmt"
	"net/http"
	"net/url"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

// search is GET /transactions/search (contract 1.2): the list and the four
// metric cards, always computed over the same filtered set (mock:
// handlers/transacoes.ts filtrar + calcularMetricas).
// @Summary Busca lançamentos com as métricas da tela
// @Description Ordenado por data desc, id desc. As métricas são calculadas sobre o mesmo conjunto filtrado.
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
// @Param search query string false "Texto na descrição, sem diferenciar maiúsculas e acentos"
// @Success 200 {object} finance.TransactionSearchResponseDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/search [get]
func (h *Handler) search(c *gin.Context) {
	filter, needle, ok := parseFilter(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	rows, err := h.store.List(ctx, filter)
	if err != nil {
		writeError(c, err)
		return
	}

	matched := make([]DetailRow, 0, len(rows))
	txRows := make([]finance.TxRow, 0, len(rows))
	for _, row := range rows {
		if !finance.SearchIn(row.Description, needle) {
			continue
		}
		matched = append(matched, row)
		txRows = append(txRows, toTxRow(row.Transaction))
	}
	metrics := finance.CalcMetrics(txRows)

	details, err := h.details(ctx, matched)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, finance.TransactionSearchResponseDTO{
		Transactions: details,
		Count:        len(matched),
		Metrics: finance.SearchMetricsDTO{
			Income:     finance.FormatCents(metrics.Income),
			Expenses:   finance.FormatCents(metrics.Expenses),
			Balance:    finance.FormatCents(metrics.Balance),
			Receivable: finance.FormatCents(metrics.Receivable),
			Payable:    finance.FormatCents(metrics.Payable),
		},
	})
}

// parseFilter reads the search query in the mock's order (handlers/
// transacoes.ts filtrar): month → from → to → search → type → status →
// ids. from/to win over month; a present-but-empty value is rejected.
// The second result is the normalised, trimmed search needle.
func parseFilter(c *gin.Context) (Filter, string, bool) {
	var filter Filter
	query := c.Request.URL.Query()

	month, monthPresent := firstQuery(query, "month")
	if monthPresent {
		if month == "" {
			writeBadRequest(c, `month inválido: "". Use yyyy-mm.`)
			return filter, "", false
		}
		if err := finance.ValidarMes("month", month); err != nil {
			writeBadRequest(c, err.Error())
			return filter, "", false
		}
	}

	from, fromPresent := firstQuery(query, "from")
	if fromPresent {
		if err := validDateBound("from", from); err != nil {
			writeBadRequest(c, err.Error())
			return filter, "", false
		}
	}
	to, toPresent := firstQuery(query, "to")
	if toPresent {
		if err := validDateBound("to", to); err != nil {
			writeBadRequest(c, err.Error())
			return filter, "", false
		}
	}

	if fromPresent || toPresent {
		if fromPresent {
			bound := date.MustParse(from)
			filter.From = &bound
		}
		if toPresent {
			bound := date.MustParse(to)
			filter.To = &bound
		}
	} else if monthPresent {
		start, end := monthBounds(month)
		filter.From = &start
		filter.To = &end
	}

	types := finance.Lista(c.Query("type"))
	if err := finance.ValidarEnum("type", types, allowedTypes); err != nil {
		writeBadRequest(c, err.Error())
		return filter, "", false
	}
	filter.Types = types

	statuses := finance.Lista(c.Query("status"))
	if err := finance.ValidarEnum("status", statuses, allowedStatuses); err != nil {
		writeBadRequest(c, err.Error())
		return filter, "", false
	}
	filter.Statuses = statuses

	for _, spec := range []struct {
		name string
		dst  *[]int64
	}{
		{"categoryId", &filter.CategoryIDs},
		{"projectId", &filter.ProjectIDs},
		{"accountId", &filter.AccountIDs},
		{"budgetId", &filter.BudgetIDs},
	} {
		values := finance.Lista(c.Query(spec.name))
		if err := finance.ValidarIds(spec.name, values); err != nil {
			writeBadRequest(c, err.Error())
			return filter, "", false
		}
		*spec.dst = finance.IDsFrom(values)
	}

	return filter, trimSearch(c.Query("search")), true
}

// firstQuery returns the first value of a query parameter and whether the
// parameter is present at all — presence, not emptiness, drives month/from/to.
func firstQuery(values url.Values, name string) (string, bool) {
	raw, present := values[name]
	if !present || len(raw) == 0 {
		return "", present
	}
	return raw[0], true
}

// validDateBound checks a from/to bound: format first (the mock only does
// that), then the calendar, so an impossible date never reaches the driver.
func validDateBound(name, value string) error {
	if value == "" {
		return fmt.Errorf(`%s inválido: "". Use yyyy-mm-dd.`, name)
	}
	if err := finance.ValidarData(name, value); err != nil {
		return err
	}
	if !isCalendarDate(value) {
		return fmt.Errorf(`%s inválido: "%s". Use yyyy-mm-dd.`, name, value)
	}
	return nil
}

// monthBounds turns yyyy-mm into the inclusive first/last day of the month.
func monthBounds(month string) (date.Date, date.Date) {
	parsed, _ := time.Parse(date.MonthLayout, month)
	start := date.New(parsed.Year(), parsed.Month(), 1)
	end := start.AddMonths(1).AddDays(-1)
	return start, end
}
