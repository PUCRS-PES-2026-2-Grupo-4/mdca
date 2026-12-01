package transaction

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

func seededSearchStore() *fakeStore {
	store := newFakeStore()
	store.partnerNames[1] = "Parceiro A"
	store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPago, Amount: "1000.00",
		Date: date.MustParse("2026-08-20"), Type: finance.TypeEntrada,
		CategoryID: 1, ProjectID: 1, PartnerID: int64Ptr(1),
		Description: "Doação mensal",
	})
	store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPago, Amount: "400.00",
		Date: date.MustParse("2026-08-21"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Material",
	})
	store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "250.50",
		Date: date.MustParse("2026-08-25"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 2, Description: "Oficina de teatro",
	})
	store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "80.00",
		Date: date.MustParse("2026-09-01"), Type: finance.TypeEntrada,
		CategoryID: 1, ProjectID: 2, Description: "Rifa",
	})
	store.seed(Transaction{
		AccountID: 1, Status: finance.StatusCancelado, Amount: "999.00",
		Date: date.MustParse("2026-08-10"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Cancelado",
		CancelReason: strPtr("duplicidade"),
	})
	return store
}

func searchGet(t *testing.T, query string) *httptest.ResponseRecorder {
	t.Helper()
	router := newTestRouter(seededSearchStore(), newFakeProjects())
	return do(router, http.MethodGet, "/api/v1/transactions/search"+query, "")
}

func decodeSearch(t *testing.T, body string) finance.TransactionSearchResponseDTO {
	t.Helper()
	var response finance.TransactionSearchResponseDTO
	if err := json.Unmarshal([]byte(body), &response); err != nil {
		t.Fatalf("decode search response: %v (body %s)", err, body)
	}
	return response
}

func idsOf(t *testing.T, body string) []int64 {
	t.Helper()
	response := decodeSearch(t, body)
	ids := make([]int64, 0, len(response.Transactions))
	for _, transaction := range response.Transactions {
		ids = append(ids, transaction.ID)
	}
	return ids
}

func assertIDs(t *testing.T, got, want []int64, body string) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v (body %s)", got, want, body)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("got %v, want %v (body %s)", got, want, body)
		}
	}
}

func TestSearchMonthAndMetrics(t *testing.T) {
	rec := searchGet(t, "?month=2026-08")
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body.String())
	}
	response := decodeSearch(t, rec.Body.String())
	// Cancelado entra na lista mas não conta em métricas.
	if response.Count != 4 || len(response.Transactions) != 4 {
		t.Fatalf("count: got %d/%d, body %s", response.Count, len(response.Transactions), rec.Body.String())
	}
	// Ordem: data desc, depois id desc.
	assertIDs(t, idsOf(t, rec.Body.String()), []int64{3, 2, 1, 5}, rec.Body.String())
	if response.Metrics.Income != "1000.00" || response.Metrics.Expenses != "400.00" ||
		response.Metrics.Balance != "600.00" || response.Metrics.Payable != "250.50" ||
		response.Metrics.Receivable != "0.00" {
		t.Fatalf("metrics: %+v", response.Metrics)
	}
}

func TestSearchFilters(t *testing.T) {
	cases := []struct {
		query string
		want  []int64
	}{
		{"?type=entrada", []int64{4, 1}},
		{"?month=2026-08&type=entrada", []int64{1}},
		{"?status=cancelado", []int64{5}},
		{"?projectId=1", []int64{2, 1, 5}},
		{"?categoryId=1,3", []int64{4, 1}},
		{"?accountId=1", []int64{4, 3, 2, 1, 5}},
		{"?accountId=", []int64{4, 3, 2, 1, 5}},
		{"?month=2026-09", []int64{4}},
		{"?from=2026-08-21&to=2026-08-25", []int64{3, 2}},
		{"?month=2026-09&from=2026-08-01&to=2026-08-31", []int64{3, 2, 1, 5}},
		{"?search=doacao", []int64{1}},
		{"?search=DOA%C3%87%C3%83O", []int64{1}},
		{"?search=%20%20", []int64{4, 3, 2, 1, 5}},
		{"?month=2030-01", []int64{}},
	}
	for _, testCase := range cases {
		t.Run(testCase.query, func(t *testing.T) {
			rec := searchGet(t, testCase.query)
			if rec.Code != http.StatusOK {
				t.Fatalf("got %d, body %s", rec.Code, rec.Body.String())
			}
			assertIDs(t, idsOf(t, rec.Body.String()), testCase.want, rec.Body.String())
		})
	}
}

func TestSearchEmptyEnvelopeIsArray(t *testing.T) {
	rec := searchGet(t, "?month=2030-01")
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d", rec.Code)
	}
	response := decodeSearch(t, rec.Body.String())
	if response.Transactions == nil || len(response.Transactions) != 0 {
		t.Fatalf("transactions must be []: %s", rec.Body.String())
	}
	if response.Count != 0 || response.Metrics.Income != "0.00" {
		t.Fatalf("empty envelope: %s", rec.Body.String())
	}
}

func TestSearchInvalidParams(t *testing.T) {
	cases := []struct {
		query    string
		contains string
	}{
		{"?month=2026-13", "month inválido"},
		{"?month=agosto", "month inválido"},
		{"?month=", "month inválido"},
		{"?type=receita", "type inválido"},
		{"?status=aberto", "status inválido"},
		{"?categoryId=abc", "categoryId inválido"},
		{"?projectId=0", "projectId inválido"},
		{"?budgetId=x", "budgetId inválido"},
		{"?from=25/08/2026", "from inválido"},
		{"?from=2026-13-40", "from inválido"},
		{"?to=", "to inválido"},
	}
	for _, testCase := range cases {
		t.Run(testCase.query, func(t *testing.T) {
			rec := searchGet(t, testCase.query)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("got %d, body %s", rec.Code, rec.Body.String())
			}
			if message := decodeError(t, rec); !strings.Contains(message, testCase.contains) {
				t.Fatalf("message %q does not contain %q", message, testCase.contains)
			}
		})
	}
}

func TestListRouteAppliesFilters(t *testing.T) {
	store := seededSearchStore()
	router := newTestRouter(store, newFakeProjects())

	rec := do(router, http.MethodGet, "/api/v1/transactions?accountId=1&status=pago", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
	var list []finance.TransactionDetailDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatal(err)
	}
	if len(list) != 2 {
		t.Fatalf("got %d items, body %s", len(list), rec.Body)
	}
	if len(store.lastFilter.AccountIDs) != 1 || store.lastFilter.AccountIDs[0] != 1 {
		t.Fatalf("filter not passed through: %+v", store.lastFilter)
	}
	if len(store.lastFilter.Statuses) != 1 || store.lastFilter.Statuses[0] != finance.StatusPago {
		t.Fatalf("filter not passed through: %+v", store.lastFilter)
	}
}

func TestSearchShowsEnrichedRows(t *testing.T) {
	store := seededSearchStore()
	router := newTestRouter(store, newFakeProjects())

	rec := do(router, http.MethodGet, "/api/v1/transactions/search?month=2026-08", "")
	response := decodeSearch(t, rec.Body.String())

	first := response.Transactions[0]
	if first.CategoryName != "Categoria 2" || first.AccountName != "Conta 1" || first.ProjectName != "Futsal Comunitário" {
		t.Fatalf("enrichment missing: %+v", first)
	}
	if first.PartnerID != nil || first.PartnerName != nil {
		t.Fatalf("no partner on this row: %+v", first)
	}
	cancelled := response.Transactions[3]
	if cancelled.CancelReason == nil || *cancelled.CancelReason != "duplicidade" {
		t.Fatalf("cancelReason must survive serialization: %+v", cancelled)
	}
	partnerRow := response.Transactions[2]
	if partnerRow.PartnerID == nil || *partnerRow.PartnerID != 1 ||
		partnerRow.PartnerName == nil || *partnerRow.PartnerName != "Parceiro A" {
		t.Fatalf("partner enrichment: %+v", partnerRow)
	}
}

// Dezembro de 2026 (caso real): o card "Pendentes" somava a entrada pendente de 300,00
// às contas a pagar e mostrava 3.449,90. A receber e a pagar não se somam.
func TestSearchMetricsSplitReceivableFromPayable(t *testing.T) {
	store := newFakeStore()
	for _, pending := range []struct{ kind, amount string }{
		{finance.TypeSaida, "99.90"},
		{finance.TypePlanejado, "800.00"},
		{finance.TypeEntrada, "300.00"},
		{finance.TypeSaida, "2000.00"},
		{finance.TypeSaida, "250.00"},
	} {
		store.seed(Transaction{
			AccountID: 1, Status: finance.StatusPendente, Amount: pending.amount,
			Date: date.MustParse("2026-12-10"), Type: pending.kind,
			CategoryID: 1, ProjectID: 1, Description: "Pendente",
		})
	}
	rec := do(newTestRouter(store, newFakeProjects()), http.MethodGet, "/api/v1/transactions/search?month=2026-12", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Metrics map[string]string `json:"metrics"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Metrics["payable"] != "3149.90" || body.Metrics["receivable"] != "300.00" {
		t.Fatalf("metrics: %+v", body.Metrics)
	}
}

func int64Ptr(value int64) *int64 {
	return &value
}
