package transaction

import (
	"bytes"
	"cmp"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/text/collate"
	"golang.org/x/text/language"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/report"
)

// Export columns: the "Colunas" step of the Relatórios screen.
const (
	ColumnDate        = "date"
	ColumnDescription = "description"
	ColumnType        = "type"
	ColumnAmount      = "amount"
	ColumnCategory    = "category"
	ColumnProject     = "project"
	ColumnAccount     = "account"
	ColumnPartner     = "partner"
	ColumnStatus      = "status"
	ColumnAttachments = "attachments"
	ColumnRecurrence  = "recurrence"
)

// exportColumnHeaders is the header of each column, as the screen names it.
var exportColumnHeaders = map[string]string{
	ColumnDate:        "Data",
	ColumnDescription: "Descrição",
	ColumnType:        "Tipo",
	ColumnAmount:      "Valor",
	ColumnCategory:    "Categoria",
	ColumnProject:     "Projeto",
	ColumnAccount:     "Conta",
	ColumnPartner:     "Parceiro",
	ColumnStatus:      "Status",
	ColumnAttachments: "Anexos",
	ColumnRecurrence:  "Recorrência",
}

// allExportColumns keeps the screen's order; it drives the error message.
var allExportColumns = []string{
	ColumnDate, ColumnDescription, ColumnType, ColumnAmount, ColumnCategory, ColumnProject,
	ColumnAccount, ColumnPartner, ColumnStatus, ColumnAttachments, ColumnRecurrence,
}

// defaultExportColumns are the columns the screen starts with checked.
var defaultExportColumns = []string{
	ColumnDate, ColumnDescription, ColumnType, ColumnAmount, ColumnCategory, ColumnProject, ColumnStatus,
}

var (
	typeLabels = map[string]string{
		finance.TypeEntrada:   "Entrada",
		finance.TypeSaida:     "Saída",
		finance.TypePlanejado: "Planejado",
	}
	statusLabels = map[string]string{
		finance.StatusPago:      "Pago",
		finance.StatusPendente:  "Pendente",
		finance.StatusCancelado: "Cancelado",
	}
	frequencyLabels = map[string]string{
		finance.FrequencyMensal:    "Mensal",
		finance.FrequencyQuinzenal: "Quinzenal",
		finance.FrequencySemanal:   "Semanal",
	}
)

// now is the clock used for the file name; tests replace it.
var now = time.Now

// maxExportRows bounds one export (memory and file size); larger results
// must be narrowed with filters. Tests lower it.
var maxExportRows = 50000

// ExportInput is the body of POST /transactions/export: the filters, columns
// and format chosen on the Relatórios screen. Every filter is optional; an
// empty list means "no restriction".
type ExportInput struct {
	Format      string   `json:"format" enums:"csv,xlsx" example:"xlsx"`
	From        string   `json:"from" example:"2026-08-01"`
	To          string   `json:"to" example:"2026-08-31"`
	ProjectIDs  []int64  `json:"projectIds"`
	CategoryIDs []int64  `json:"categoryIds"`
	Types       []string `json:"types" example:"entrada,saida"`
	Statuses    []string `json:"statuses" example:"pago"`
	Columns     []string `json:"columns" example:"date,description,type,amount"`
	// IncludeTotals defaults to true, like the screen's checkbox.
	IncludeTotals *bool `json:"includeTotals"`
}

// exportRequest is a validated ExportInput.
type exportRequest struct {
	format        string
	filter        Filter
	columns       []string
	includeTotals bool
}

// export is POST /transactions/export: the transactions matching the filters,
// with the chosen columns in the chosen order, as a CSV or XLSX download named
// relatorio-<Y-m-d-H-i-s>.<format>.
// @Summary Exporta lançamentos (relatório)
// @Description Gera um arquivo CSV ou XLSX com os lançamentos que atendem aos filtros, nas colunas e na ordem pedidas. Com includeTotals (padrão true), acrescenta os totais por categoria e por projeto (lançamentos cancelados não entram nos totais). Limite de 50000 lançamentos por arquivo.
// @Tags transactions
// @Accept json
// @Produce text/csv
// @Produce application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
// @Param body body ExportInput true "Filtros, colunas e formato"
// @Success 200 {file} file "Arquivo do relatório (Content-Disposition: attachment)"
// @Failure 400 {object} finance.ErrorResponse
// @Failure 422 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/export [post]
func (h *Handler) export(c *gin.Context) {
	req, ok := readExportInput(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	req.filter.Limit = maxExportRows + 1
	rows, err := h.store.List(ctx, req.filter)
	if err != nil {
		writeError(c, err)
		return
	}
	if len(rows) > maxExportRows {
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": fmt.Sprintf(
			"O relatório passa de %d lançamentos. Refine os filtros.", maxExportRows)})
		return
	}

	var attachmentCounts map[int64]int
	if slices.Contains(req.columns, ColumnAttachments) {
		ids := make([]int64, len(rows))
		for i, row := range rows {
			ids[i] = row.ID
		}
		attachments, err := h.store.Attachments(ctx, ids)
		if err != nil {
			writeError(c, err)
			return
		}
		attachmentCounts = make(map[int64]int, len(attachments))
		for id, files := range attachments {
			attachmentCounts[id] = len(files)
		}
	}
	var projectNames map[int64]string
	if req.includeTotals || slices.Contains(req.columns, ColumnProject) {
		projectNames = h.projectNames(ctx, projectIDsOf(rows))
	}

	tables := []report.Table{transactionsTable(rows, req.columns, projectNames, attachmentCounts)}
	if req.includeTotals {
		tables = append(tables,
			totalsTable("Categoria", rows,
				func(row DetailRow) int64 { return row.CategoryID },
				func(row DetailRow) string { return row.CategoryName }),
			totalsTable("Projeto", rows,
				func(row DetailRow) int64 { return row.ProjectID },
				func(row DetailRow) string { return projectLabel(row.ProjectID, projectNames) }),
		)
	}

	var file bytes.Buffer
	if err := report.Write(&file, req.format, tables); err != nil {
		writeError(c, fmt.Errorf("export: %w", err))
		return
	}
	c.Header("Content-Disposition", `attachment; filename="`+report.FileName(now(), req.format)+`"`)
	c.Data(http.StatusOK, report.ContentType(req.format), file.Bytes())
}

// readExportInput decodes and validates the body: format → from → to →
// types → statuses → ids → columns.
func readExportInput(c *gin.Context) (exportRequest, bool) {
	var req exportRequest
	var in ExportInput
	decoder := json.NewDecoder(c.Request.Body)
	if err := decoder.Decode(&in); err != nil || decoder.Decode(&struct{}{}) != io.EOF {
		writeBadRequest(c, msgBodyInvalid)
		return req, false
	}

	if !slices.Contains(report.Formats, in.Format) {
		writeBadRequest(c, fmt.Sprintf("format inválido: %q. Use %s.", in.Format, strings.Join(report.Formats, ", ")))
		return req, false
	}
	req.format = in.Format

	for _, bound := range []struct {
		name, value string
		dst         **date.Date
	}{
		{"from", in.From, &req.filter.From},
		{"to", in.To, &req.filter.To},
	} {
		if bound.value == "" {
			continue
		}
		if !isCalendarDate(bound.value) {
			writeBadRequest(c, fmt.Sprintf("%s inválido: %q. Use yyyy-mm-dd.", bound.name, bound.value))
			return req, false
		}
		parsed := date.MustParse(bound.value)
		*bound.dst = &parsed
	}
	if req.filter.From != nil && req.filter.To != nil && req.filter.From.After(req.filter.To.Time) {
		writeBadRequest(c, "from não pode ser posterior a to.")
		return req, false
	}

	if err := finance.ValidarEnum("types", in.Types, allowedTypes); err != nil {
		writeBadRequest(c, err.Error())
		return req, false
	}
	req.filter.Types = in.Types
	if err := finance.ValidarEnum("statuses", in.Statuses, allowedStatuses); err != nil {
		writeBadRequest(c, err.Error())
		return req, false
	}
	req.filter.Statuses = in.Statuses

	for _, ids := range []struct {
		name   string
		values []int64
		dst    *[]int64
	}{
		{"projectIds", in.ProjectIDs, &req.filter.ProjectIDs},
		{"categoryIds", in.CategoryIDs, &req.filter.CategoryIDs},
	} {
		for _, id := range ids.values {
			if id <= 0 {
				writeBadRequest(c, fmt.Sprintf("%s inválido: %d.", ids.name, id))
				return req, false
			}
		}
		*ids.dst = ids.values
	}

	columns, err := exportColumns(in.Columns)
	if err != nil {
		writeBadRequest(c, err.Error())
		return req, false
	}
	req.columns = columns
	req.includeTotals = in.IncludeTotals == nil || *in.IncludeTotals
	return req, true
}

// exportColumns validates the requested columns; absent means the screen's
// default selection.
func exportColumns(requested []string) ([]string, error) {
	if requested == nil {
		return defaultExportColumns, nil
	}
	if len(requested) == 0 {
		return nil, errors.New("columns: selecione pelo menos uma coluna.")
	}
	seen := make(map[string]bool, len(requested))
	for _, column := range requested {
		if _, known := exportColumnHeaders[column]; !known {
			return nil, fmt.Errorf("columns inválido: %q. Use %s.", column, strings.Join(allExportColumns, ", "))
		}
		if seen[column] {
			return nil, fmt.Errorf("columns: %q repetida.", column)
		}
		seen[column] = true
	}
	return requested, nil
}

func transactionsTable(rows []DetailRow, columns []string, projectNames map[int64]string, attachmentCounts map[int64]int) report.Table {
	table := report.Table{Headers: make([]string, len(columns)), Rows: make([][]any, len(rows))}
	for i, column := range columns {
		table.Headers[i] = exportColumnHeaders[column]
	}
	for i, row := range rows {
		cells := make([]any, len(columns))
		for j, column := range columns {
			cells[j] = exportCell(row, column, projectNames, attachmentCounts)
		}
		table.Rows[i] = cells
	}
	return table
}

func exportCell(row DetailRow, column string, projectNames map[int64]string, attachmentCounts map[int64]int) any {
	switch column {
	case ColumnDate:
		return report.Date(row.Date.Time)
	case ColumnDescription:
		return row.Description
	case ColumnType:
		return label(typeLabels, row.Type)
	case ColumnAmount:
		// O sinal fica no valor: a coluna Tipo pode não ser exportada.
		if row.Type == finance.TypeEntrada {
			return report.Money(amountCents(row))
		}
		return report.Money(-amountCents(row))
	case ColumnCategory:
		return row.CategoryName
	case ColumnProject:
		return projectLabel(row.ProjectID, projectNames)
	case ColumnAccount:
		return row.AccountName
	case ColumnPartner:
		if row.PartnerName == nil {
			return ""
		}
		return *row.PartnerName
	case ColumnStatus:
		return label(statusLabels, row.Status)
	case ColumnAttachments:
		return attachmentCounts[row.ID]
	case ColumnRecurrence:
		if row.RecurrenceFrequency == nil || *row.RecurrenceFrequency == "" {
			return "Não"
		}
		return label(frequencyLabels, *row.RecurrenceFrequency)
	default:
		return ""
	}
}

// totalsTable sums the exported rows by group (category or project id):
// Entradas and Saídas are paid rows, A receber and A pagar are pending ones
// (planejado is always a payable), and Saldo = Entradas − Saídas (paid only).
// Cancelado contributes nothing, as everywhere in the service. Groups are
// sorted by label in Portuguese collation, then by id (distinct projects may
// share a name); the last line is the overall total.
func totalsTable(groupHeader string, rows []DetailRow, idOf func(DetailRow) int64, labelOf func(DetailRow) string) report.Table {
	type totals struct {
		id                                    int64
		label                                 string
		income, expenses, receivable, payable int64
	}
	byGroup := map[int64]*totals{}
	overall := totals{label: "Total geral"}
	for _, row := range rows {
		if row.Status == finance.StatusCancelado {
			continue
		}
		id := idOf(row)
		sums := byGroup[id]
		if sums == nil {
			sums = &totals{id: id, label: labelOf(row)}
			byGroup[id] = sums
		}
		cents := amountCents(row)
		paid, inflow := row.Status == finance.StatusPago, row.Type == finance.TypeEntrada
		for _, target := range []*totals{sums, &overall} {
			switch {
			case paid && inflow:
				target.income += cents
			case paid:
				target.expenses += cents
			case inflow:
				target.receivable += cents
			default:
				target.payable += cents
			}
		}
	}

	groups := make([]*totals, 0, len(byGroup))
	for _, sums := range byGroup {
		groups = append(groups, sums)
	}
	collator := collate.New(language.BrazilianPortuguese, collate.IgnoreCase)
	slices.SortFunc(groups, func(a, b *totals) int {
		if order := collator.CompareString(a.label, b.label); order != 0 {
			return order
		}
		if order := strings.Compare(a.label, b.label); order != 0 {
			return order
		}
		return cmp.Compare(a.id, b.id)
	})

	line := func(sums *totals) []any {
		return []any{sums.label, report.Money(sums.income), report.Money(sums.expenses),
			report.Money(sums.receivable), report.Money(sums.payable), report.Money(sums.income - sums.expenses)}
	}
	table := report.Table{
		Headers: []string{groupHeader, "Entradas", "Saídas", "A receber", "A pagar", "Saldo"},
		Rows:    make([][]any, 0, len(groups)+1),
	}
	for _, sums := range groups {
		table.Rows = append(table.Rows, line(sums))
	}
	table.Rows = append(table.Rows, line(&overall))
	return table
}

// projectLabel is the project's name, or "Projeto <id>" when the management
// service could not resolve it.
func projectLabel(id int64, names map[int64]string) string {
	if name := names[id]; name != "" {
		return name
	}
	return fmt.Sprintf("Projeto %d", id)
}

func label(labels map[string]string, value string) string {
	if text, ok := labels[value]; ok {
		return text
	}
	return value
}

func amountCents(row DetailRow) int64 {
	cents, _ := finance.ParseCents(row.Amount)
	return cents
}
