package page

import (
	"context"
	"net/http"
	"regexp"
	"sort"
	"strings"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/management"
	"github.com/gin-gonic/gin"
)

var monthRegex = regexp.MustCompile(`^\d{4}-(0[1-9]|1[0-2])$`)

// shortListSize is how many rows the Visão geral short lists show.
const shortListSize = 3

type Projects interface {
	List(ctx context.Context) ([]management.Project, error)
}

type Handler struct {
	store    Store
	projects Projects
}

func NewHandler(store Store, projects Projects) *Handler {
	return &Handler{store: store, projects: projects}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.Group("/pages").GET("/visao-geral", h.visaoGeral)
}

// overview holds the inputs of one Visão geral computation: the active rows
// (in repository order, date desc), their DB rows by id for names, and the
// month-scoped subsets the cards and breakdowns share.
type overview struct {
	month   string
	today   string
	rows    []finance.TxRow
	byID    map[int64]Row
	budgets []BudgetRow

	// projects in management order; degraded when the management-service is down.
	projects     []management.Project
	degraded     bool
	projectNames map[int64]string

	income     []finance.TxRow // paid entradas of the month
	expenses   []finance.TxRow // paid saídas of the month
	pending    []finance.TxRow // every pending row
	receivable []finance.TxRow // pending entradas of the month
	payable    []finance.TxRow // pending saídas and planejados of the month
}

// visaoGeral godoc
// @Summary Dados da tela Visão geral
// @Tags pages
// @Produce json
// @Param month query string false "Mês (yyyy-mm, padrão: mês atual)"
// @Success 200 {object} finance.VisaoGeralResponseDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/pages/visao-geral [get]
func (h *Handler) visaoGeral(c *gin.Context) {
	month := c.Query("month")
	if month == "" {
		month = date.Today().Month()
	}
	if !monthRegex.MatchString(month) {
		c.JSON(http.StatusBadRequest, gin.H{"error": `month inválido: "` + month + `". Use yyyy-mm.`})
		return
	}
	ctx := c.Request.Context()
	dbRows, err := h.store.ListActiveTransactions(ctx)
	if err != nil {
		writeError(c, err)
		return
	}
	budgets, err := h.store.ListBudgets(ctx)
	if err != nil {
		writeError(c, err)
		return
	}
	// On a management outage names render "" (plan decision).
	projects, err := h.projects.List(ctx)
	c.JSON(http.StatusOK, newOverview(month, date.Today().String(), dbRows, budgets, projects, err != nil).response())
}

func newOverview(month, today string, dbRows []Row, budgets []BudgetRow, projects []management.Project, degraded bool) *overview {
	if degraded {
		projects = nil
	}
	o := &overview{
		month:        month,
		today:        today,
		rows:         make([]finance.TxRow, 0, len(dbRows)),
		byID:         make(map[int64]Row, len(dbRows)),
		budgets:      budgets,
		projects:     projects,
		degraded:     degraded,
		projectNames: make(map[int64]string, len(projects)),
	}
	for _, p := range projects {
		o.projectNames[p.ID] = p.Name
	}
	for _, r := range dbRows {
		row := rowToTxRow(r)
		o.rows = append(o.rows, row)
		o.byID[r.ID] = r
		inMonth := len(row.Date) >= 7 && row.Date[:7] == month
		switch {
		case row.Status == finance.StatusPago && inMonth && row.Type == finance.TypeEntrada:
			o.income = append(o.income, row)
		case row.Status == finance.StatusPago && inMonth && row.Type == finance.TypeSaida:
			o.expenses = append(o.expenses, row)
		case row.Status == finance.StatusPendente:
			o.pending = append(o.pending, row)
			switch {
			case inMonth && row.Type == finance.TypeEntrada:
				o.receivable = append(o.receivable, row)
			case inMonth:
				o.payable = append(o.payable, row)
			}
		}
	}
	return o
}

func (o *overview) response() finance.VisaoGeralResponseDTO {
	income, expenses := sumRows(o.income), sumRows(o.expenses)
	byProject, total := o.byProject()
	return finance.VisaoGeralResponseDTO{
		Month: o.month,
		Result: finance.VisaoGeralResultDTO{
			Income:              finance.FormatCents(income),
			Expenses:            finance.FormatCents(expenses),
			Balance:             finance.FormatCents(income - expenses),
			Receivable:          finance.FormatCents(sumRows(o.receivable)),
			Payable:             finance.FormatCents(sumRows(o.payable)),
			ProjectedBalance30d: finance.FormatCents(finance.SaldoProjetado(o.rows, o.today, 30)),
		},
		LatestTransactions:   o.summaries(o.latest()),
		ActiveRecurringCount: len(finance.UltimaDeCadaSerie(o.rows)),
		UpcomingDue:          o.summaries(o.upcoming()),
		BudgetUsage:          o.budgetUsage(),
		ExpensesByCategory:   o.byCategory(o.expenses, expenses),
		IncomeByCategory:     o.byCategory(o.income, income),
		ByProject:            byProject,
		TotalByProject:       total,
	}
}

// latest is the newest paid rows of the month dated up to today (date desc,
// id desc). Pending rows, overdue or not, are listed by upcoming instead (#293).
func (o *overview) latest() []finance.TxRow {
	rows := make([]finance.TxRow, 0, len(o.rows))
	for _, row := range o.rows {
		if row.Status == finance.StatusPago && strings.HasPrefix(row.Date, o.month) && row.Date <= o.today {
			rows = append(rows, row)
		}
	}
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].Date != rows[j].Date {
			return rows[i].Date > rows[j].Date
		}
		return rows[i].ID > rows[j].ID
	})
	return firstN(rows, shortListSize)
}

// upcoming is the nearest pending rows (date asc, id asc).
func (o *overview) upcoming() []finance.TxRow {
	rows := append([]finance.TxRow(nil), o.pending...)
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].Date != rows[j].Date {
			return rows[i].Date < rows[j].Date
		}
		return rows[i].ID < rows[j].ID
	})
	return firstN(rows, shortListSize)
}

// budgetUsage reports the paid spend of each budget's project inside the
// budget window around the month (same number as realized in /budgets/search).
func (o *overview) budgetUsage() []finance.BudgetUsageDTO {
	rowsByProject := make(map[int64][]finance.TxRow)
	for _, row := range o.rows {
		rowsByProject[row.ProjectID] = append(rowsByProject[row.ProjectID], row)
	}
	usage := make([]finance.BudgetUsageDTO, 0, len(o.budgets))
	for _, b := range o.budgets {
		from, to, err := finance.JanelaOrcamento(b.Period, o.month)
		if err != nil {
			continue
		}
		spent := finance.CalcularUso(rowsByProject[b.ProjectID], from, to).Realized
		total, err := finance.ParseCents(b.Amount)
		if err != nil {
			total = 0
		}
		usage = append(usage, finance.BudgetUsageDTO{
			ProjectID:   b.ProjectID,
			ProjectName: o.projectNames[b.ProjectID],
			Total:       b.Amount,
			Spent:       finance.FormatCents(spent),
			Pct:         finance.Percent(spent, total),
		})
	}
	return usage
}

// byCategory sums rows per category, largest first; ties keep the order in
// which the category first appears among all active rows.
func (o *overview) byCategory(rows []finance.TxRow, total int64) []finance.CategoryBreakdownDTO {
	firstIndex := make(map[int64]int)
	names := make(map[int64]string)
	for i, row := range o.rows {
		if _, ok := firstIndex[row.CategoryID]; !ok {
			firstIndex[row.CategoryID] = i
		}
		if name := o.byID[row.ID].CategoryName; name != "" && names[row.CategoryID] == "" {
			names[row.CategoryID] = name
		}
	}
	amounts := make(map[int64]int64)
	for _, row := range rows {
		amounts[row.CategoryID] += row.AmountCents
	}
	ids := make([]int64, 0, len(amounts))
	for id := range amounts {
		ids = append(ids, id)
	}
	sort.Slice(ids, func(i, j int) bool {
		if amounts[ids[i]] != amounts[ids[j]] {
			return amounts[ids[i]] > amounts[ids[j]]
		}
		return firstIndex[ids[i]] < firstIndex[ids[j]]
	})
	breakdown := make([]finance.CategoryBreakdownDTO, 0, len(ids))
	for _, id := range ids {
		breakdown = append(breakdown, finance.CategoryBreakdownDTO{
			CategoryID:   id,
			CategoryName: names[id],
			Amount:       finance.FormatCents(amounts[id]),
			Pct:          finance.Percent(amounts[id], total),
		})
	}
	return breakdown
}

// byProject is the month result per project, in management order (or, when
// the management-service is down, in order of first appearance among rows
// then budgets). Projects with nothing in the month are left out; the total
// is the sum of the listed rows.
func (o *overview) byProject() ([]finance.ProjectResultDTO, finance.ProjectTotalsDTO) {
	income, expenses := sumByProject(o.income), sumByProject(o.expenses)
	receivable, payable := sumByProject(o.receivable), sumByProject(o.payable)
	var totalIncome, totalExpenses, totalReceivable, totalPayable int64
	results := make([]finance.ProjectResultDTO, 0)
	for _, id := range o.projectOrder() {
		inc, exp, rec, pay := income[id], expenses[id], receivable[id], payable[id]
		if inc == 0 && exp == 0 && rec == 0 && pay == 0 {
			continue
		}
		totalIncome += inc
		totalExpenses += exp
		totalReceivable += rec
		totalPayable += pay
		results = append(results, finance.ProjectResultDTO{
			ProjectID:   id,
			ProjectName: o.projectNames[id],
			Income:      finance.FormatCents(inc),
			Expenses:    finance.FormatCents(exp),
			Balance:     finance.FormatCents(inc - exp),
			Receivable:  finance.FormatCents(rec),
			Payable:     finance.FormatCents(pay),
		})
	}
	return results, finance.ProjectTotalsDTO{
		Income:     finance.FormatCents(totalIncome),
		Expenses:   finance.FormatCents(totalExpenses),
		Balance:    finance.FormatCents(totalIncome - totalExpenses),
		Receivable: finance.FormatCents(totalReceivable),
		Payable:    finance.FormatCents(totalPayable),
	}
}

func (o *overview) projectOrder() []int64 {
	if !o.degraded {
		ids := make([]int64, 0, len(o.projects))
		for _, p := range o.projects {
			ids = append(ids, p.ID)
		}
		return ids
	}
	seen := make(map[int64]bool)
	var ids []int64
	add := func(id int64) {
		if !seen[id] {
			seen[id] = true
			ids = append(ids, id)
		}
	}
	for _, row := range o.rows {
		add(row.ProjectID)
	}
	for _, b := range o.budgets {
		add(b.ProjectID)
	}
	return ids
}

func (o *overview) summaries(rows []finance.TxRow) []finance.TransactionSummaryDTO {
	summaries := make([]finance.TransactionSummaryDTO, 0, len(rows))
	for _, row := range rows {
		db := o.byID[row.ID]
		summaries = append(summaries, finance.TransactionSummaryDTO{
			ID:           row.ID,
			Description:  db.Description,
			Type:         row.Type,
			Status:       row.Status,
			Amount:       finance.FormatCents(row.AmountCents),
			Date:         row.Date,
			CategoryID:   row.CategoryID,
			CategoryName: db.CategoryName,
			ProjectID:    row.ProjectID,
			ProjectName:  o.projectNames[row.ProjectID],
			AccountID:    row.AccountID,
			AccountName:  db.AccountName,
			Recurring:    row.Recurring(),
		})
	}
	return summaries
}

func rowToTxRow(r Row) finance.TxRow {
	tx := finance.TxRow{
		ID:         r.ID,
		Type:       r.Type,
		Status:     r.Status,
		Date:       r.Date,
		CategoryID: r.CategoryID,
		AccountID:  r.AccountID,
		ProjectID:  r.ProjectID,
	}
	if cents, err := finance.ParseCents(r.Amount); err == nil {
		tx.AmountCents = cents
	}
	if r.RecurrenceFreq != nil && *r.RecurrenceFreq != "" {
		tx.Recurrence = &finance.Recurrence{Frequency: *r.RecurrenceFreq}
		if r.RecurrenceEndMode != nil {
			tx.Recurrence.EndMode = *r.RecurrenceEndMode
		}
		if r.RecurrenceEndValue != nil {
			tx.Recurrence.EndValue = *r.RecurrenceEndValue
		}
	}
	return tx
}

func sumRows(rows []finance.TxRow) int64 {
	var sum int64
	for _, row := range rows {
		sum += row.AmountCents
	}
	return sum
}

func sumByProject(rows []finance.TxRow) map[int64]int64 {
	sums := make(map[int64]int64)
	for _, row := range rows {
		sums[row.ProjectID] += row.AmountCents
	}
	return sums
}

func firstN(rows []finance.TxRow, n int) []finance.TxRow {
	if len(rows) > n {
		return rows[:n]
	}
	return rows
}

func writeError(c *gin.Context, err error) {
	c.JSON(http.StatusInternalServerError, gin.H{"error": "erro interno do servidor"})
}
