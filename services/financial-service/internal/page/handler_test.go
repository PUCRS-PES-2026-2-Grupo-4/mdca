package page

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/management"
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

func TestVisaoGeralAgosto2026(t *testing.T) {
	store := &fakeStore{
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
	projects := &fakeProjects{projects: []management.Project{
		{ID: 5, Name: "Geral"},
		{ID: 1, Name: "Reforço Escolar"},
		{ID: 2, Name: "Futsal Comunitário"},
		{ID: 3, Name: "Inclusão Digital"},
		{ID: 4, Name: "Saúde em Movimento"},
	}}
	router := newTestRouter(store, projects)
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
	if result["income"] != "91200.00" || result["expenses"] != "45890.00" || result["balance"] != "45310.00" || result["planned"] != "50600.00" {
		t.Fatalf("result mismatch: %+v", result)
	}
}
