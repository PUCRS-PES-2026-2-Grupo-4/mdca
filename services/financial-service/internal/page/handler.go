package page

import (
	"context"
	"net/http"
	"regexp"
	"sort"

	"github.com/gin-gonic/gin"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/management"
)

var monthRegex = regexp.MustCompile(`^\d{4}-(0[1-9]|1[0-2])$`)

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

type categoryBreakdown struct {
	categoryID   int64
	categoryName string
	amountCents  int64
	firstIndex   int
}

type projectResult struct {
	projectID   int64
	projectName string
	incomeCents int64
	expenses    int64
	planned     int64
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
	cents, err := finance.ParseCents(r.Amount)
	if err == nil {
		tx.AmountCents = cents
	}
	if r.RecurrenceFreq != nil && *r.RecurrenceFreq != "" {
		tx.Recurrence = &finance.Recurrence{
			Frequency: *r.RecurrenceFreq,
		}
		if r.RecurrenceEndMode != nil {
			tx.Recurrence.EndMode = *r.RecurrenceEndMode
		}
		if r.RecurrenceEndValue != nil {
			tx.Recurrence.EndValue = *r.RecurrenceEndValue
		}
	}
	return tx
}

func budgetRowToTxRows(rows []finance.TxRow, br BudgetRow) []finance.TxRow {
	// not directly used, but keep pattern - budgets handled differently
	_ = br
	return rows
}

func (h *Handler) visaoGeral(c *gin.Context) {
	month := c.Query("month")
	if month == "" {
		month = date.Today().Month()
	}
	if !monthRegex.MatchString(month) {
		c.JSON(http.StatusBadRequest, gin.H{"error": `month inválido: "` + month + `". Use yyyy-mm.`})
		return
	}

	activeRowsDB, err := h.store.ListActiveTransactions(c.Request.Context())
	if err != nil {
		writeError(c, err)
		return
	}

	budgetsDB, err := h.store.ListBudgets(c.Request.Context())
	if err != nil {
		writeError(c, err)
		return
	}

	activeRows := make([]finance.TxRow, 0, len(activeRowsDB))
	for _, r := range activeRowsDB {
		activeRows = append(activeRows, rowToTxRow(r))
	}

	today := date.Today().String()
	// month scoped computations
	doMes := func(row finance.TxRow) bool {
		return len(row.Date) >= 7 && row.Date[:7] == month
	}

	pagas := make([]finance.TxRow, 0, len(activeRows))
	for _, row := range activeRows {
		if row.Status == finance.StatusPago && doMes(row) {
			pagas = append(pagas, row)
		}
	}

	entradasDoMes := make([]finance.TxRow, 0)
	saidasDoMes := make([]finance.TxRow, 0)
	for _, row := range pagas {
		if row.Type == finance.TypeEntrada {
			entradasDoMes = append(entradasDoMes, row)
		} else if row.Type == finance.TypeSaida {
			saidasDoMes = append(saidasDoMes, row)
		}
	}

	pendentes := make([]finance.TxRow, 0, len(activeRows))
	for _, row := range activeRows {
		if row.Status == finance.StatusPendente {
			pendentes = append(pendentes, row)
		}
	}
	pendentesDoMes := make([]finance.TxRow, 0)
	for _, row := range pendentes {
		if doMes(row) {
			pendentesDoMes = append(pendentesDoMes, row)
		}
	}

	projectsList, listErr := h.projects.List(c.Request.Context())
	projectMap := make(map[int64]string)
	for _, p := range projectsList {
		projectMap[p.ID] = p.Name
	}

	incomeCents := sumRows(entradasDoMes)
	expensesCents := sumRows(saidasDoMes)
	plannedCents := sumRows(pendentesDoMes)

	projectedBalance30d := finance.SaldoProjetado(activeRows, today, 30)

	// latest transactions: active, date <= today, sort date DESC then id DESC, limit 3
	latestAll := make([]finance.TxRow, 0, len(activeRows))
	for _, row := range activeRows {
		if row.Date <= today {
			latestAll = append(latestAll, row)
		}
	}
	sort.Slice(latestAll, func(i, j int) bool {
		if latestAll[i].Date != latestAll[j].Date {
			return latestAll[i].Date > latestAll[j].Date
		}
		return latestAll[i].ID > latestAll[j].ID
	})
	latest := latestAll
	if len(latest) > 3 {
		latest = latest[:3]
	}

	activeRecurringCount := len(finance.UltimaDeCadaSerie(activeRows))

	// upcoming due: pending rows, sort date ASC then id ASC, limit 3
	upcoming := make([]finance.TxRow, 0, len(pendentes))
	for _, row := range pendentes {
		upcoming = append(upcoming, row)
	}
	sort.Slice(upcoming, func(i, j int) bool {
		if upcoming[i].Date != upcoming[j].Date {
			return upcoming[i].Date < upcoming[j].Date
		}
		return upcoming[i].ID < upcoming[j].ID
	})
	if len(upcoming) > 3 {
		upcoming = upcoming[:3]
	}

	// budget usage
	budgetUsageList := make([]finance.BudgetUsageDTO, 0, len(budgetsDB))
	for _, br := range budgetsDB {
		from, to, err := finance.JanelaOrcamento(br.Period, month)
		if err != nil {
			continue
		}
		// get rows for this project
		projectRows := make([]finance.TxRow, 0)
		for _, row := range activeRows {
			if row.ProjectID == br.ProjectID {
				projectRows = append(projectRows, row)
			}
		}
		usage := finance.CalcularUso(projectRows, from, to)
		spent := usage.Realized
		total, err := finance.ParseCents(br.Amount)
		if err != nil {
			total = 0
		}
		pct := finance.Percent(spent, total)
		pname := projectMap[br.ProjectID]
		if listErr != nil {
			pname = ""
		}
		budgetUsageList = append(budgetUsageList, finance.BudgetUsageDTO{
			ProjectID:   br.ProjectID,
			ProjectName: pname,
			Total:       br.Amount,
			Spent:       finance.FormatCents(spent),
			Pct:         pct,
		})
	}

	// category breakdowns
	expByCat := breakdownByCategory(saidasDoMes, buildFirstAppearance(saidasDoMes, activeRows)) // month scoped paid expenses
	incByCat := breakdownByCategory(entradasDoMes, buildFirstAppearance(entradasDoMes, activeRows))

	expByCatDTO := make([]finance.CategoryBreakdownDTO, 0, len(expByCat))
	for _, b := range expByCat {
		name := findCategoryName(activeRowsDB, b.categoryID)
		pct := finance.Percent(b.amountCents, expensesCents)
		expByCatDTO = append(expByCatDTO, finance.CategoryBreakdownDTO{
			CategoryID:   b.categoryID,
			CategoryName: name,
			Amount:       finance.FormatCents(b.amountCents),
			Pct:          pct,
		})
	}
	incByCatDTO := make([]finance.CategoryBreakdownDTO, 0, len(incByCat))
	for _, b := range incByCat {
		name := findCategoryName(activeRowsDB, b.categoryID)
		pct := finance.Percent(b.amountCents, incomeCents)
		incByCatDTO = append(incByCatDTO, finance.CategoryBreakdownDTO{
			CategoryID:   b.categoryID,
			CategoryName: name,
			Amount:       finance.FormatCents(b.amountCents),
			Pct:          pct,
		})
	}

	// byProject - iterate projects in management list order
	byProjectList := make([]finance.ProjectResultDTO, 0)
	totalByProjIncome := int64(0)
	totalByProjExpenses := int64(0)
	totalByProjPlanned := int64(0)

	if listErr != nil {
		// degrade: order projects by first appearance in tx rows then budgets
		seen := map[int64]bool{}
		// from tx rows
		for _, row := range activeRowsDB {
			if !seen[row.ProjectID] {
				seen[row.ProjectID] = true
				byProjectList = append(byProjectList, computeProjectRow(row.ProjectID, "", entradasDoMes, saidasDoMes, pendentesDoMes))
			}
		}
		for _, br := range budgetsDB {
			if !seen[br.ProjectID] {
				seen[br.ProjectID] = true
				byProjectList = append(byProjectList, computeProjectRow(br.ProjectID, "", entradasDoMes, saidasDoMes, pendentesDoMes))
			}
		}
	} else {
		for _, p := range projectsList {
			byProjectList = append(byProjectList, computeProjectRow(p.ID, projectMap[p.ID], entradasDoMes, saidasDoMes, pendentesDoMes))
		}
	}

	// filter: skip rows where income==0 && expenses==0 && planned==0
	filteredByProject := make([]finance.ProjectResultDTO, 0)
	for _, pr := range byProjectList {
		inc, _ := finance.ParseCents(pr.Income)
		exp, _ := finance.ParseCents(pr.Expenses)
		pln, _ := finance.ParseCents(pr.Planned)
		if inc == 0 && exp == 0 && pln == 0 {
			continue
		}
		filteredByProject = append(filteredByProject, pr)
		totalByProjIncome += inc
		totalByProjExpenses += exp
		totalByProjPlanned += pln
	}

	resp := finance.VisaoGeralResponseDTO{
		Month: month,
		Result: finance.VisaoGeralResultDTO{
			Income:              finance.FormatCents(incomeCents),
			Expenses:            finance.FormatCents(expensesCents),
			Balance:             finance.FormatCents(incomeCents - expensesCents),
			Planned:             finance.FormatCents(plannedCents),
			ProjectedBalance30d: finance.FormatCents(projectedBalance30d),
		},
		LatestTransactions:   rowsToSummaries(latest, activeRowsDB, projectMap, listErr != nil),
		ActiveRecurringCount: activeRecurringCount,
		UpcomingDue:          rowsToSummaries(upcoming, activeRowsDB, projectMap, listErr != nil),
		BudgetUsage:          budgetUsageList,
		ExpensesByCategory:   expByCatDTO,
		IncomeByCategory:     incByCatDTO,
		ByProject:            filteredByProject,
		TotalByProject: finance.ProjectTotalsDTO{
			Income:   finance.FormatCents(totalByProjIncome),
			Expenses: finance.FormatCents(totalByProjExpenses),
			Balance:  finance.FormatCents(totalByProjIncome - totalByProjExpenses),
			Planned:  finance.FormatCents(totalByProjPlanned),
		},
	}
	c.JSON(http.StatusOK, resp)
}

func sumRows(rows []finance.TxRow) int64 {
	var s int64
	for _, r := range rows {
		s += r.AmountCents
	}
	return s
}

func findCategoryName(rowsDB []Row, catID int64) string {
	for _, r := range rowsDB {
		if r.CategoryID == catID && r.CategoryName != "" {
			return r.CategoryName
		}
	}
	return ""
}

type catBreak struct {
	categoryID  int64
	amountCents int64
	firstIndex  int // by appearance order in original date-desc list context? but we have month scoped rows
}

func buildFirstAppearance(rows []finance.TxRow, global []finance.TxRow) map[int64]int {
	fa := make(map[int64]int)
	// build from global in order
	for i, r := range global {
		if _, ok := fa[r.CategoryID]; !ok {
			fa[r.CategoryID] = i
		}
	}
	// if missing (shouldn't happen), fill from rows
	for i, r := range rows {
		if _, ok := fa[r.CategoryID]; !ok {
			fa[r.CategoryID] = i
		}
	}
	return fa
}

func breakdownByCategory(rows []finance.TxRow, firstAppearance map[int64]int) []categoryBreakdown {
	vals := make(map[int64]int64)
	for _, r := range rows {
		vals[r.CategoryID] += r.AmountCents
	}
	res := make([]categoryBreakdown, 0, len(vals))
	for cid, amt := range vals {
		idx := firstAppearance[cid]
		res = append(res, categoryBreakdown{categoryID: cid, amountCents: amt, firstIndex: idx})
	}
	sort.Slice(res, func(i, j int) bool {
		if res[i].amountCents != res[j].amountCents {
			return res[i].amountCents > res[j].amountCents
		}
		return res[i].firstIndex < res[j].firstIndex
	})
	return res
}

func rowsToSummaries(rows []finance.TxRow, rowsDB []Row, projectMap map[int64]string, projectsDegraded bool) []finance.TransactionSummaryDTO {
	res := make([]finance.TransactionSummaryDTO, 0, len(rows))
	for _, r := range rows {
		dbRow := findDBRow(rowsDB, r.ID)
		pname := projectMap[r.ProjectID]
		if projectsDegraded {
			pname = ""
		}
		res = append(res, finance.TransactionSummaryDTO{
			ID:           r.ID,
			Description:  dbRow.Description, // we don't have description in Row struct? check
			Type:         r.Type,
			Status:       r.Status,
			Amount:       finance.FormatCents(r.AmountCents),
			Date:         r.Date,
			CategoryID:   r.CategoryID,
			CategoryName: dbRow.CategoryName,
			ProjectID:    r.ProjectID,
			ProjectName:  pname,
			AccountID:    r.AccountID,
			AccountName:  dbRow.AccountName,
			Recurring:    r.Recurring(),
		})
	}
	return res
}

func findDBRow(rowsDB []Row, id int64) Row {
	for _, r := range rowsDB {
		if r.ID == id {
			return r
		}
	}
	return Row{}
}

func computeProjectRow(pid int64, pname string, entradasDoMes, saidasDoMes, pendentesDoMes []finance.TxRow) finance.ProjectResultDTO {
	inc := int64(0)
	for _, r := range entradasDoMes {
		if r.ProjectID == pid {
			inc += r.AmountCents
		}
	}
	exp := int64(0)
	for _, r := range saidasDoMes {
		if r.ProjectID == pid {
			exp += r.AmountCents
		}
	}
	pln := int64(0)
	for _, r := range pendentesDoMes {
		if r.ProjectID == pid {
			pln += r.AmountCents
		}
	}
	return finance.ProjectResultDTO{
		ProjectID:   pid,
		ProjectName: pname,
		Income:      finance.FormatCents(inc),
		Expenses:    finance.FormatCents(exp),
		Balance:     finance.FormatCents(inc - exp),
		Planned:     finance.FormatCents(pln),
	}
}

func writeError(c *gin.Context, err error) {
	c.JSON(http.StatusInternalServerError, gin.H{"error": "erro interno do servidor"})
}
