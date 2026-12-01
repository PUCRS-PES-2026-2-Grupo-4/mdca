package page

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/management"
	"github.com/gin-gonic/gin"
)

type fakeStore struct {
	active  []Row
	budgets []BudgetRow
}

func (f *fakeStore) ListActiveTransactions(ctx context.Context) ([]Row, error) {
	return f.active, nil
}
func (f *fakeStore) ListBudgets(ctx context.Context) ([]BudgetRow, error) {
	return f.budgets, nil
}

type fakeProjects struct {
	projects []management.Project
	err      error
}

func (f *fakeProjects) List(ctx context.Context) ([]management.Project, error) {
	if f.err != nil {
		return nil, f.err
	}
	return f.projects, nil
}

func newTestRouter(store Store, projects Projects) *gin.Engine {
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	h := NewHandler(store, projects)
	h.RegisterRoutes(engine.Group("/api/v1"))
	return engine
}

func TestMonthInvalid(t *testing.T) {
	store := &fakeStore{}
	projects := &fakeProjects{projects: []management.Project{}}
	router := newTestRouter(store, projects)
	req := httptest.NewRequest(http.MethodGet, "/api/v1/pages/visao-geral?month=agosto", nil)
	resp := httptest.NewRecorder()
	router.ServeHTTP(resp, req)
	if resp.Code != http.StatusBadRequest {
		t.Fatalf("want 400, got %d", resp.Code)
	}
	if resp.Body.String() == "" {
		t.Fatal("empty body")
	}
}

func strptr(s string) *string { return &s }

// augustStore is the mock's August 2026 seed (golden numbers of the frontend mock).
func augustStore() *fakeStore {
	return &fakeStore{
		active: []Row{
			{ID: 91, Type: "saida", Status: "pago", Amount: "28500.00", Date: "2026-08-22", CategoryID: 6, CategoryName: "Pessoal", AccountID: 1, AccountName: "Conta Corrente — Banco do Brasil", ProjectID: 3, Description: "Contrato Dev — Sprint 14"},
			{ID: 90, Type: "entrada", Status: "pago", Amount: "15000.00", Date: "2026-08-20", CategoryID: 1, CategoryName: "Doações", AccountID: 1, AccountName: "Conta Corrente — Banco do Brasil", ProjectID: 1, Description: "Doação mensal — Parceiro A", RecurrenceFreq: strptr("mensal"), RecurrenceEndMode: strptr("nunca")},
			{ID: 89, Type: "saida", Status: "pago", Amount: "4320.00", Date: "2026-08-18", CategoryID: 7, CategoryName: "Infra", AccountID: 3, AccountName: "Conta PJ — Sicredi", ProjectID: 5, Description: "Licenças SaaS Ferramentas", RecurrenceFreq: strptr("mensal"), RecurrenceEndMode: strptr("nunca")},
			{ID: 88, Type: "entrada", Status: "pago", Amount: "42000.00", Date: "2026-08-15", CategoryID: 2, CategoryName: "Patrocínio", AccountID: 1, AccountName: "Conta Corrente — Banco do Brasil", ProjectID: 2, Description: "Patrocínio Projeto Futsal"},
			{ID: 87, Type: "saida", Status: "pago", Amount: "9870.00", Date: "2026-08-12", CategoryID: 7, CategoryName: "Infra", AccountID: 3, AccountName: "Conta PJ — Sicredi", ProjectID: 5, Description: "Servidores AWS — Agosto", RecurrenceFreq: strptr("mensal"), RecurrenceEndMode: strptr("nunca")},
			{ID: 86, Type: "entrada", Status: "pago", Amount: "8000.00", Date: "2026-08-08", CategoryID: 4, CategoryName: "Serviços", AccountID: 1, AccountName: "Conta Corrente — Banco do Brasil", ProjectID: 1, Description: "Consultoria pedagógica"},
			{ID: 85, Type: "planejado", Status: "pendente", Amount: "5600.00", Date: "2026-08-30", CategoryID: 10, CategoryName: "Material", AccountID: 4, AccountName: "Caixa físico", ProjectID: 1, Description: "Material didático Q3"},
			{ID: 84, Type: "planejado", Status: "pendente", Amount: "3200.00", Date: "2026-08-28", CategoryID: 9, CategoryName: "Operações", AccountID: 4, AccountName: "Caixa físico", ProjectID: 2, Description: "Uniformes — Futsal"},
			{ID: 83, Type: "entrada", Status: "pago", Amount: "1200.00", Date: "2026-08-05", CategoryID: 1, CategoryName: "Doações", AccountID: 2, AccountName: "Poupança — Caixa", ProjectID: 5, Description: "Doação semanal — Igreja São José", RecurrenceFreq: strptr("semanal"), RecurrenceEndMode: strptr("nunca")},
			{ID: 82, Type: "saida", Status: "pago", Amount: "3200.00", Date: "2026-08-01", CategoryID: 9, CategoryName: "Operações", AccountID: 1, AccountName: "Conta Corrente — Banco do Brasil", ProjectID: 5, Description: "Aluguel da sede — Agosto", RecurrenceFreq: strptr("mensal"), RecurrenceEndMode: strptr("nunca")},
			{ID: 81, Type: "saida", Status: "cancelado", Amount: "2800.00", Date: "2026-08-14", CategoryID: 8, CategoryName: "Marketing", AccountID: 3, AccountName: "Conta PJ — Sicredi", ProjectID: 5, Description: "Campanha de captação"},
			{ID: 80, Type: "entrada", Status: "pago", Amount: "25000.00", Date: "2026-08-10", CategoryID: 3, CategoryName: "Editais", AccountID: 1, AccountName: "Conta Corrente — Banco do Brasil", ProjectID: 1, Description: "Edital FNDE — Repasse Agosto"},
			{ID: 79, Type: "saida", Status: "pendente", Amount: "32000.00", Date: "2026-08-05", CategoryID: 6, CategoryName: "Pessoal", AccountID: 1, AccountName: "Conta Corrente — Banco do Brasil", ProjectID: 5, Description: "Folha de pagamento — Agosto", RecurrenceFreq: strptr("mensal"), RecurrenceEndMode: strptr("nunca")},
			{ID: 78, Type: "planejado", Status: "pendente", Amount: "1800.00", Date: "2026-08-26", CategoryID: 10, CategoryName: "Material", AccountID: 4, AccountName: "Caixa físico", ProjectID: 4, Description: "Oficina de teatro — Materiais"},
			{ID: 77, Type: "entrada", Status: "pendente", Amount: "8000.00", Date: "2026-08-24", CategoryID: 1, CategoryName: "Doações", AccountID: 2, AccountName: "Poupança — Caixa", ProjectID: 3, Description: "Doação — Instituto Horizonte"},
			{ID: 76, Type: "saida", Status: "pago", Amount: "32000.00", Date: "2026-07-05", CategoryID: 6, CategoryName: "Pessoal", AccountID: 1, AccountName: "Conta Corrente — Banco do Brasil", ProjectID: 5, Description: "Folha de pagamento — Julho", RecurrenceFreq: strptr("mensal"), RecurrenceEndMode: strptr("nunca")},
			{ID: 75, Type: "entrada", Status: "pago", Amount: "25000.00", Date: "2026-07-10", CategoryID: 3, CategoryName: "Editais", AccountID: 1, AccountName: "Conta Corrente — Banco do Brasil", ProjectID: 1, Description: "Edital FNDE — Repasse Julho"},
			{ID: 74, Type: "saida", Status: "pago", Amount: "2800.00", Date: "2026-07-18", CategoryID: 8, CategoryName: "Marketing", AccountID: 3, AccountName: "Conta PJ — Sicredi", ProjectID: 5, Description: "Marketing institucional"},
			{ID: 73, Type: "saida", Status: "pendente", Amount: "3200.00", Date: "2026-09-01", CategoryID: 9, CategoryName: "Operações", AccountID: 1, AccountName: "Conta Corrente — Banco do Brasil", ProjectID: 5, Description: "Aluguel da sede — Setembro", RecurrenceFreq: strptr("mensal"), RecurrenceEndMode: strptr("nunca")},
			{ID: 72, Type: "entrada", Status: "pendente", Amount: "8000.00", Date: "2026-09-05", CategoryID: 1, CategoryName: "Doações", AccountID: 2, AccountName: "Poupança — Caixa", ProjectID: 1, Description: "Doação — Instituto Horizonte", RecurrenceFreq: strptr("mensal"), RecurrenceEndMode: strptr("nunca")},
			{ID: 71, Type: "planejado", Status: "pendente", Amount: "4500.00", Date: "2026-09-25", CategoryID: 10, CategoryName: "Material", AccountID: 4, AccountName: "Caixa físico", ProjectID: 1, Description: "Material escolar Q4"},
		},
		budgets: []BudgetRow{
			{ID: 1, ProjectID: 1, Period: "Mensal", Amount: "50000.00"},
			{ID: 2, ProjectID: 2, Period: "Mensal", Amount: "30000.00"},
			{ID: 3, ProjectID: 3, Period: "Mensal", Amount: "40000.00"},
			{ID: 4, ProjectID: 4, Period: "Mensal", Amount: "25000.00"},
		},
	}
}

func augustProjects() *fakeProjects {
	return &fakeProjects{projects: []management.Project{
		{ID: 5, Name: "Geral"},
		{ID: 1, Name: "Reforço Escolar"},
		{ID: 2, Name: "Futsal Comunitário"},
		{ID: 3, Name: "Inclusão Digital"},
		{ID: 4, Name: "Saúde em Movimento"},
	}}
}

func TestVisaoGeralAgosto2026(t *testing.T) {
	router := newTestRouter(augustStore(), augustProjects())
	req := httptest.NewRequest(http.MethodGet, "/api/v1/pages/visao-geral?month=2026-08", nil)
	resp := httptest.NewRecorder()
	router.ServeHTTP(resp, req)
	if resp.Code != http.StatusOK {
		t.Fatalf("want 200, got %d: %s", resp.Code, resp.Body.String())
	}
	var body map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&body)
	if body["month"] != "2026-08" {
		t.Fatalf("month mismatch")
	}
	result := body["result"].(map[string]interface{})
	if result["income"] != "91200.00" || result["expenses"] != "45890.00" || result["balance"] != "45310.00" ||
		result["payable"] != "42600.00" || result["receivable"] != "8000.00" {
		t.Fatalf("result mismatch: %+v", result)
	}
}

type overviewBody struct {
	BudgetUsage []struct {
		ProjectID   int64   `json:"projectId"`
		ProjectName string  `json:"projectName"`
		Spent       string  `json:"spent"`
		Pct         float64 `json:"pct"`
	} `json:"budgetUsage"`
	ExpensesByCategory []struct {
		CategoryID   int64  `json:"categoryId"`
		CategoryName string `json:"categoryName"`
		Amount       string `json:"amount"`
	} `json:"expensesByCategory"`
	ByProject []struct {
		ProjectID   int64  `json:"projectId"`
		ProjectName string `json:"projectName"`
		Balance     string `json:"balance"`
		Receivable  string `json:"receivable"`
		Payable     string `json:"payable"`
	} `json:"byProject"`
	TotalByProject struct {
		Balance    string `json:"balance"`
		Receivable string `json:"receivable"`
		Payable    string `json:"payable"`
	} `json:"totalByProject"`
}

func getOverview(t *testing.T, projects Projects) overviewBody {
	t.Helper()
	resp := httptest.NewRecorder()
	newTestRouter(augustStore(), projects).ServeHTTP(resp, httptest.NewRequest(http.MethodGet, "/api/v1/pages/visao-geral?month=2026-08", nil))
	if resp.Code != http.StatusOK {
		t.Fatalf("want 200, got %d: %s", resp.Code, resp.Body.String())
	}
	var body overviewBody
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	return body
}

func TestVisaoGeralBreakdowns(t *testing.T) {
	body := getOverview(t, augustProjects())

	wantProjects := []int64{5, 1, 2, 3, 4} // management order
	if len(body.ByProject) != len(wantProjects) {
		t.Fatalf("byProject: %+v", body.ByProject)
	}
	for i, id := range wantProjects {
		if body.ByProject[i].ProjectID != id {
			t.Fatalf("byProject order: %+v", body.ByProject)
		}
	}
	if body.ByProject[0].ProjectName != "Geral" || body.ByProject[0].Balance != "-16190.00" ||
		body.ByProject[0].Payable != "32000.00" || body.ByProject[0].Receivable != "0.00" {
		t.Fatalf("byProject[0]: %+v", body.ByProject[0])
	}
	if body.TotalByProject.Balance != "45310.00" || body.TotalByProject.Payable != "42600.00" || body.TotalByProject.Receivable != "8000.00" {
		t.Fatalf("totalByProject: %+v", body.TotalByProject)
	}
	if len(body.BudgetUsage) != 4 || body.BudgetUsage[2].ProjectName != "Inclusão Digital" || body.BudgetUsage[2].Spent != "28500.00" || body.BudgetUsage[2].Pct != 71.3 {
		t.Fatalf("budgetUsage: %+v", body.BudgetUsage)
	}
	wantCategories := []struct {
		id     int64
		name   string
		amount string
	}{{6, "Pessoal", "28500.00"}, {7, "Infra", "14190.00"}, {9, "Operações", "3200.00"}}
	if len(body.ExpensesByCategory) != len(wantCategories) {
		t.Fatalf("expensesByCategory: %+v", body.ExpensesByCategory)
	}
	for i, want := range wantCategories {
		got := body.ExpensesByCategory[i]
		if got.CategoryID != want.id || got.CategoryName != want.name || got.Amount != want.amount {
			t.Fatalf("expensesByCategory[%d]: %+v", i, got)
		}
	}
}

// latestIDs runs the Visão geral for 2026-08 over store as seen from today and
// checks that every listed row is paid and dated up to today.
func latestIDs(t *testing.T, store *fakeStore, today string) []int64 {
	t.Helper()
	got := newOverview("2026-08", today, store.active, store.budgets, augustProjects().projects, false).response()
	ids := make([]int64, 0, len(got.LatestTransactions))
	for _, tx := range got.LatestTransactions {
		if tx.Status != "pago" || tx.Date > today {
			t.Fatalf("latest has a non-paid or future row: %+v", tx)
		}
		ids = append(ids, tx.ID)
	}
	return ids
}

func TestVisaoGeralLatestOnlyPaidUpToToday(t *testing.T) {
	// 77 (pendente, 2026-08-24) and 79 (pendente, overdue) are not "últimos" (#293).
	if got, want := latestIDs(t, augustStore(), "2026-08-25"), []int64{91, 90, 89}; !slices.Equal(got, want) {
		t.Fatalf("latest: got %v, want %v", got, want)
	}
	// A pending row dated exactly today (77) is not listed either.
	if got, want := latestIDs(t, augustStore(), "2026-08-24"), []int64{91, 90, 89}; !slices.Equal(got, want) {
		t.Fatalf("latest on 2026-08-24: got %v, want %v", got, want)
	}
	// Paid rows dated after today are not listed either.
	if got, want := latestIDs(t, augustStore(), "2026-08-19"), []int64{89, 88, 87}; !slices.Equal(got, want) {
		t.Fatalf("latest before 2026-08-20: got %v, want %v", got, want)
	}
}

func TestVisaoGeralLatestEmptyWithoutPaidRows(t *testing.T) {
	store := &fakeStore{active: []Row{
		{ID: 2, Type: "entrada", Status: "pendente", Amount: "10.00", Date: "2026-08-01"},
		{ID: 1, Type: "saida", Status: "pendente", Amount: "10.00", Date: "2026-09-01"},
	}}
	if got := latestIDs(t, store, "2026-08-25"); len(got) != 0 {
		t.Fatalf("latest should be empty: %v", got)
	}
	resp := httptest.NewRecorder()
	newTestRouter(store, augustProjects()).ServeHTTP(resp, httptest.NewRequest(http.MethodGet, "/api/v1/pages/visao-geral?month=2026-08", nil))
	var body struct {
		LatestTransactions []json.RawMessage `json:"latestTransactions"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body.LatestTransactions == nil || len(body.LatestTransactions) != 0 {
		t.Fatalf("latestTransactions should be [], got %v", body.LatestTransactions)
	}
}

func TestVisaoGeralManagementOutage(t *testing.T) {
	body := getOverview(t, &fakeProjects{err: errors.New("down")})

	wantProjects := []int64{3, 1, 5, 2, 4} // first appearance among rows, then budgets
	if len(body.ByProject) != len(wantProjects) {
		t.Fatalf("byProject: %+v", body.ByProject)
	}
	for i, id := range wantProjects {
		if body.ByProject[i].ProjectID != id || body.ByProject[i].ProjectName != "" {
			t.Fatalf("byProject: %+v", body.ByProject)
		}
	}
	for _, usage := range body.BudgetUsage {
		if usage.ProjectName != "" {
			t.Fatalf("budgetUsage name should degrade to empty: %+v", usage)
		}
	}
	if body.TotalByProject.Balance != "45310.00" {
		t.Fatalf("totalByProject: %+v", body.TotalByProject)
	}
}

// decemberStore is the real case of December 2026: pendentes −99,90, −800 (planejado),
// +300 (entrada), −2000 and −250, plus paid rows in November and on 2026-12-01.
func decemberStore() *fakeStore {
	return &fakeStore{active: []Row{
		{ID: 14, Type: "saida", Status: "pendente", Amount: "250.00", Date: "2026-12-28", ProjectID: 1},
		{ID: 13, Type: "saida", Status: "pendente", Amount: "2000.00", Date: "2026-12-20", ProjectID: 2},
		{ID: 12, Type: "entrada", Status: "pendente", Amount: "300.00", Date: "2026-12-15", ProjectID: 1},
		{ID: 11, Type: "planejado", Status: "pendente", Amount: "800.00", Date: "2026-12-10", ProjectID: 1},
		{ID: 10, Type: "saida", Status: "pendente", Amount: "99.90", Date: "2026-12-05", ProjectID: 1},
		{ID: 9, Type: "entrada", Status: "pago", Amount: "1000.00", Date: "2026-12-01", ProjectID: 1},
		{ID: 8, Type: "saida", Status: "pago", Amount: "120.00", Date: "2026-11-28", ProjectID: 1},
		{ID: 7, Type: "entrada", Status: "pago", Amount: "500.00", Date: "2026-11-15", ProjectID: 2},
		{ID: 6, Type: "saida", Status: "pago", Amount: "60.00", Date: "2026-11-03", ProjectID: 1},
		{ID: 5, Type: "saida", Status: "pago", Amount: "40.00", Date: "2026-10-30", ProjectID: 1},
	}}
}

// The "Planejado" card and column summed the +300 receivable with the payables
// (R$ 3.449,90; Projeto Alfa R$ 1.449,90). A receber e a pagar não se somam.
func TestVisaoGeralSplitsReceivableFromPayable(t *testing.T) {
	projects := &fakeProjects{projects: []management.Project{{ID: 1, Name: "Projeto Alfa"}, {ID: 2, Name: "Projeto Beta"}}}
	resp := httptest.NewRecorder()
	newTestRouter(decemberStore(), projects).ServeHTTP(resp, httptest.NewRequest(http.MethodGet, "/api/v1/pages/visao-geral?month=2026-12", nil))
	if resp.Code != http.StatusOK {
		t.Fatalf("want 200, got %d: %s", resp.Code, resp.Body.String())
	}
	var body struct {
		Result         map[string]string `json:"result"`
		ByProject      []map[string]any  `json:"byProject"`
		TotalByProject map[string]string `json:"totalByProject"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body.Result["payable"] != "3149.90" || body.Result["receivable"] != "300.00" {
		t.Fatalf("result: %+v", body.Result)
	}
	if len(body.ByProject) != 2 {
		t.Fatalf("byProject: %+v", body.ByProject)
	}
	alfa, beta := body.ByProject[0], body.ByProject[1]
	if alfa["projectName"] != "Projeto Alfa" || alfa["payable"] != "1149.90" || alfa["receivable"] != "300.00" {
		t.Fatalf("byProject[0]: %+v", alfa)
	}
	if beta["payable"] != "2000.00" || beta["receivable"] != "0.00" {
		t.Fatalf("byProject[1]: %+v", beta)
	}
	if body.TotalByProject["payable"] != "3149.90" || body.TotalByProject["receivable"] != "300.00" {
		t.Fatalf("totalByProject: %+v", body.TotalByProject)
	}
}

// Moving to November must not list the December payment of 2026-12-01.
func TestVisaoGeralLatestOnlyFromSelectedMonth(t *testing.T) {
	store := decemberStore()
	got := newOverview("2026-11", "2026-12-01", store.active, nil, nil, false).response()
	ids := make([]int64, 0, len(got.LatestTransactions))
	for _, tx := range got.LatestTransactions {
		ids = append(ids, tx.ID)
	}
	if want := []int64{8, 7, 6}; !slices.Equal(ids, want) {
		t.Fatalf("latest of 2026-11: got %v, want %v", ids, want)
	}
}
