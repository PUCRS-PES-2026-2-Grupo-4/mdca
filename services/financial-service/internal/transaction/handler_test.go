package transaction

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

type fakeStore struct {
	transactions map[int64]Transaction
	nextID       int64
	lastFilter   Filter
}

func newFakeStore() *fakeStore {
	return &fakeStore{transactions: map[int64]Transaction{}, nextID: 1}
}

func (s *fakeStore) List(_ context.Context, f Filter) ([]Transaction, error) {
	s.lastFilter = f
	out := []Transaction{}
	for id := int64(1); id < s.nextID; id++ {
		if t, ok := s.transactions[id]; ok && (f.AccountID == 0 || t.AccountID == f.AccountID) {
			out = append(out, t)
		}
	}
	return out, nil
}

func (s *fakeStore) Get(_ context.Context, id int64) (*Transaction, error) {
	t, ok := s.transactions[id]
	if !ok {
		return nil, ErrNotFound
	}
	return &t, nil
}

func (s *fakeStore) Create(_ context.Context, t *Transaction) error {
	if t.CategoryID == 404 {
		return ErrInvalidReference
	}
	t.ID = s.nextID
	s.nextID++
	s.transactions[t.ID] = *t
	return nil
}

func (s *fakeStore) Update(_ context.Context, t *Transaction) error {
	if _, ok := s.transactions[t.ID]; !ok {
		return ErrNotFound
	}
	s.transactions[t.ID] = *t
	return nil
}

func (s *fakeStore) Delete(_ context.Context, id int64) error {
	if _, ok := s.transactions[id]; !ok {
		return ErrNotFound
	}
	delete(s.transactions, id)
	return nil
}

func newTestRouter(store Store) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	NewHandler(store).RegisterRoutes(r.Group("/api/v1"))
	return r
}

func do(r http.Handler, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

const validBody = `{"accountId":1,"status":"pendente","amount":"1500.50","date":"2026-08-22","type":"saida","notes":"Aluguel","categoryId":2}`

func TestTransactionCRUD(t *testing.T) {
	r := newTestRouter(newFakeStore())

	rec := do(r, http.MethodPost, "/api/v1/transactions", validBody)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", rec.Code, rec.Body)
	}
	var created Transaction
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.ID != 1 || created.Amount != "1500.50" || created.Date.Format(dateLayout) != "2026-08-22" {
		t.Fatalf("unexpected created transaction: %+v", created)
	}

	if rec := do(r, http.MethodGet, "/api/v1/transactions/1", ""); rec.Code != http.StatusOK {
		t.Fatalf("get: got %d", rec.Code)
	}

	rec = do(r, http.MethodGet, "/api/v1/transactions?accountId=1", "")
	var list []Transaction
	_ = json.Unmarshal(rec.Body.Bytes(), &list)
	if rec.Code != http.StatusOK || len(list) != 1 {
		t.Fatalf("list: got %d, %d items", rec.Code, len(list))
	}

	paid := strings.Replace(validBody, "pendente", "pago", 1)
	rec = do(r, http.MethodPut, "/api/v1/transactions/1", paid)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"status":"pago"`) {
		t.Fatalf("update: got %d, body %s", rec.Code, rec.Body)
	}

	if rec := do(r, http.MethodDelete, "/api/v1/transactions/1", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d", rec.Code)
	}
	if rec := do(r, http.MethodGet, "/api/v1/transactions/1", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("get after delete: got %d", rec.Code)
	}
}

func TestTransactionListFilter(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)

	rec := do(r, http.MethodGet, "/api/v1/transactions?accountId=1&categoryId=2&budgetId=3&type=saida&status=pago&from=2026-08-01&to=2026-08-31", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("list: got %d, body %s", rec.Code, rec.Body)
	}
	f := store.lastFilter
	if f.AccountID != 1 || f.CategoryID != 2 || f.BudgetID != 3 || f.Type != "saida" || f.Status != "pago" ||
		f.From == nil || f.From.Format(dateLayout) != "2026-08-01" || f.To == nil || f.To.Format(dateLayout) != "2026-08-31" {
		t.Fatalf("unexpected filter: %+v", f)
	}
}

func TestTransactionValidation(t *testing.T) {
	r := newTestRouter(newFakeStore())
	with := func(old, new string) string { return strings.Replace(validBody, old, new, 1) }

	cases := []struct {
		name, method, path, body string
		want                     int
	}{
		{"missing fields", http.MethodPost, "/api/v1/transactions", `{"accountId":1}`, http.StatusBadRequest},
		{"malformed json", http.MethodPost, "/api/v1/transactions", `{`, http.StatusBadRequest},
		{"invalid type", http.MethodPost, "/api/v1/transactions", with(`"saida"`, `"outro"`), http.StatusBadRequest},
		{"invalid status", http.MethodPost, "/api/v1/transactions", with(`"pendente"`, `"pagando"`), http.StatusBadRequest},
		{"zero amount", http.MethodPost, "/api/v1/transactions", with(`"1500.50"`, `"0.00"`), http.StatusBadRequest},
		{"negative amount", http.MethodPost, "/api/v1/transactions", with(`"1500.50"`, `"-10"`), http.StatusBadRequest},
		{"too many decimals", http.MethodPost, "/api/v1/transactions", with(`"1500.50"`, `"1.505"`), http.StatusBadRequest},
		{"invalid date", http.MethodPost, "/api/v1/transactions", with(`"2026-08-22"`, `"22/08/2026"`), http.StatusBadRequest},
		{"unknown category", http.MethodPost, "/api/v1/transactions", with(`"categoryId":2`, `"categoryId":404`), http.StatusUnprocessableEntity},
		{"paired with itself", http.MethodPut, "/api/v1/transactions/1", with(`"accountId":1`, `"accountId":1,"pairedTransactionId":1`), http.StatusBadRequest},
		{"invalid id", http.MethodGet, "/api/v1/transactions/abc", "", http.StatusBadRequest},
		{"invalid filter id", http.MethodGet, "/api/v1/transactions?accountId=x", "", http.StatusBadRequest},
		{"invalid filter date", http.MethodGet, "/api/v1/transactions?from=agosto", "", http.StatusBadRequest},
		{"update missing", http.MethodPut, "/api/v1/transactions/99", validBody, http.StatusNotFound},
		{"delete missing", http.MethodDelete, "/api/v1/transactions/99", "", http.StatusNotFound},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if rec := do(r, tc.method, tc.path, tc.body); rec.Code != tc.want {
				t.Fatalf("got %d, want %d (body %s)", rec.Code, tc.want, rec.Body)
			}
		})
	}
}
