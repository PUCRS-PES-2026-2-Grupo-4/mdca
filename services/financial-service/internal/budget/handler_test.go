package budget

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

type itemKey struct {
	budgetID   int64
	categoryID int64
}

type fakeStore struct {
	budgets map[int64]Budget
	items   map[itemKey]Item
	nextID  int64
}

func newFakeStore() *fakeStore {
	return &fakeStore{budgets: map[int64]Budget{}, items: map[itemKey]Item{}, nextID: 1}
}

// normalizeAmount mimics how Postgres NUMERIC(14, 2) stores a value, so the fake
// store exercises the same write round-trip the real repository does via RETURNING.
func normalizeAmount(v string) string {
	intPart, frac := v, ""
	if dot := strings.IndexByte(v, '.'); dot >= 0 {
		intPart, frac = v[:dot], v[dot+1:]
	}
	for len(frac) < 2 {
		frac += "0"
	}
	return intPart + "." + frac[:2]
}

func (s *fakeStore) List(_ context.Context, f Filter) ([]Budget, error) {
	out := []Budget{}
	for id := int64(1); id < s.nextID; id++ {
		b, ok := s.budgets[id]
		if !ok {
			continue
		}
		if f.ProjectID > 0 && b.ProjectID != f.ProjectID {
			continue
		}
		if f.AccountID > 0 && (b.AccountID == nil || *b.AccountID != f.AccountID) {
			continue
		}
		if f.Period != "" && b.Period != f.Period {
			continue
		}
		out = append(out, b)
	}
	return out, nil
}

func (s *fakeStore) Get(_ context.Context, id int64) (*Budget, error) {
	b, ok := s.budgets[id]
	if !ok {
		return nil, ErrNotFound
	}
	return &b, nil
}

func (s *fakeStore) Create(_ context.Context, b *Budget) error {
	for _, existing := range s.budgets {
		if existing.ProjectID == b.ProjectID && existing.Period == b.Period {
			return ErrConflict
		}
	}
	b.ID = s.nextID
	s.nextID++
	b.Amount = normalizeAmount(b.Amount)
	s.budgets[b.ID] = *b
	return nil
}

func (s *fakeStore) Update(_ context.Context, b *Budget) error {
	if _, ok := s.budgets[b.ID]; !ok {
		return ErrNotFound
	}
	b.Amount = normalizeAmount(b.Amount)
	s.budgets[b.ID] = *b
	return nil
}

func (s *fakeStore) Delete(_ context.Context, id int64) error {
	if _, ok := s.budgets[id]; !ok {
		return ErrNotFound
	}
	delete(s.budgets, id)
	for key := range s.items {
		if key.budgetID == id {
			delete(s.items, key)
		}
	}
	return nil
}

func (s *fakeStore) ListItems(_ context.Context, budgetID int64) ([]Item, error) {
	out := []Item{}
	for key, item := range s.items {
		if key.budgetID == budgetID {
			out = append(out, item)
		}
	}
	return out, nil
}

func (s *fakeStore) GetItem(_ context.Context, budgetID, categoryID int64) (*Item, error) {
	item, ok := s.items[itemKey{budgetID, categoryID}]
	if !ok {
		return nil, ErrItemNotFound
	}
	return &item, nil
}

func (s *fakeStore) CreateItem(_ context.Context, i *Item) error {
	if _, ok := s.budgets[i.BudgetID]; !ok {
		return ErrInvalidReference
	}
	key := itemKey{i.BudgetID, i.CategoryID}
	if _, ok := s.items[key]; ok {
		return ErrItemConflict
	}
	i.Amount = normalizeAmount(i.Amount)
	s.items[key] = *i
	return nil
}

func (s *fakeStore) UpdateItem(_ context.Context, i *Item) error {
	key := itemKey{i.BudgetID, i.CategoryID}
	if _, ok := s.items[key]; !ok {
		return ErrItemNotFound
	}
	i.Amount = normalizeAmount(i.Amount)
	s.items[key] = *i
	return nil
}

func (s *fakeStore) DeleteItem(_ context.Context, budgetID, categoryID int64) error {
	key := itemKey{budgetID, categoryID}
	if _, ok := s.items[key]; !ok {
		return ErrItemNotFound
	}
	delete(s.items, key)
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

func TestBudgetCRUD(t *testing.T) {
	r := newTestRouter(newFakeStore())

	rec := do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"40000.00","period":"Mensal"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", rec.Code, rec.Body)
	}
	var created Budget
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.ID != 1 || created.Amount != "40000.00" || created.Period != "Mensal" {
		t.Fatalf("unexpected created budget: %+v", created)
	}
	if created.AccountID != nil {
		t.Fatalf("accountId should be null when omitted, got %d", *created.AccountID)
	}

	if rec := do(r, http.MethodGet, "/api/v1/budgets/1", ""); rec.Code != http.StatusOK {
		t.Fatalf("get: got %d", rec.Code)
	}

	rec = do(r, http.MethodGet, "/api/v1/budgets", "")
	var list []Budget
	_ = json.Unmarshal(rec.Body.Bytes(), &list)
	if rec.Code != http.StatusOK || len(list) != 1 {
		t.Fatalf("list: got %d, %d items", rec.Code, len(list))
	}

	rec = do(r, http.MethodPut, "/api/v1/budgets/1", `{"projectId":1,"accountId":7,"amount":"50000.00","period":"Anual"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("update: got %d, body %s", rec.Code, rec.Body)
	}
	var updated Budget
	_ = json.Unmarshal(rec.Body.Bytes(), &updated)
	if updated.AccountID == nil || *updated.AccountID != 7 || updated.Period != "Anual" {
		t.Fatalf("unexpected updated budget: %+v", updated)
	}

	if rec := do(r, http.MethodDelete, "/api/v1/budgets/1", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d", rec.Code)
	}
	if rec := do(r, http.MethodGet, "/api/v1/budgets/1", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("get after delete: got %d", rec.Code)
	}
}

func TestBudgetZeroAmountIsAllowed(t *testing.T) {
	r := newTestRouter(newFakeStore())

	// Unlike transactions (CHECK amount > 0), budgets accept zero (CHECK amount >= 0).
	for _, body := range []string{
		`{"projectId":1,"accountId":1,"amount":"0","period":"Mensal"}`,
		`{"projectId":2,"accountId":1,"amount":"0.00","period":"Mensal"}`,
	} {
		if rec := do(r, http.MethodPost, "/api/v1/budgets", body); rec.Code != http.StatusCreated {
			t.Fatalf("zero amount %s: got %d, body %s", body, rec.Code, rec.Body)
		}
	}
}

// A write must answer with the amount as the database stores it, not with the
// string the client sent: POST "7500" and GET must not disagree on "7500.00".
func TestBudgetAmountIsReturnedAsStored(t *testing.T) {
	r := newTestRouter(newFakeStore())

	rec := do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":1,"amount":"7500","period":"Mensal"}`)
	var created Budget
	_ = json.Unmarshal(rec.Body.Bytes(), &created)
	if rec.Code != http.StatusCreated || created.Amount != "7500.00" {
		t.Fatalf("create: got %d amount %q, want 201 and %q", rec.Code, created.Amount, "7500.00")
	}

	rec = do(r, http.MethodPut, "/api/v1/budgets/1", `{"projectId":1,"accountId":1,"amount":"8000","period":"Mensal"}`)
	var updated Budget
	_ = json.Unmarshal(rec.Body.Bytes(), &updated)
	if rec.Code != http.StatusOK || updated.Amount != "8000.00" {
		t.Fatalf("update: got %d amount %q, want 200 and %q", rec.Code, updated.Amount, "8000.00")
	}

	rec = do(r, http.MethodPost, "/api/v1/budgets/1/items", `{"categoryId":1,"amount":"300"}`)
	var item Item
	_ = json.Unmarshal(rec.Body.Bytes(), &item)
	if rec.Code != http.StatusCreated || item.Amount != "300.00" {
		t.Fatalf("create item: got %d amount %q, want 201 and %q", rec.Code, item.Amount, "300.00")
	}

	rec = do(r, http.MethodPut, "/api/v1/budgets/1/items/1", `{"amount":"450.5"}`)
	var updatedItem Item
	_ = json.Unmarshal(rec.Body.Bytes(), &updatedItem)
	if rec.Code != http.StatusOK || updatedItem.Amount != "450.50" {
		t.Fatalf("update item: got %d amount %q, want 200 and %q", rec.Code, updatedItem.Amount, "450.50")
	}
}

// accountId is optional: a budget belongs to a project, and tying it to a bank
// account is US12 (Could Have). Omitted and explicit null both mean "no account".
func TestBudgetAccountIsOptional(t *testing.T) {
	r := newTestRouter(newFakeStore())

	cases := []struct {
		name, body string
	}{
		{"omitted", `{"projectId":1,"amount":"100.00","period":"Mensal"}`},
		{"explicit null", `{"projectId":2,"accountId":null,"amount":"100.00","period":"Mensal"}`},
	}
	for i, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := do(r, http.MethodPost, "/api/v1/budgets", tc.body)
			var b Budget
			_ = json.Unmarshal(rec.Body.Bytes(), &b)
			if rec.Code != http.StatusCreated || b.AccountID != nil {
				t.Fatalf("got %d accountId %v, want 201 and null (body %s)", rec.Code, b.AccountID, rec.Body)
			}
			if b.ID != int64(i+1) {
				t.Fatalf("unexpected id %d", b.ID)
			}
		})
	}

	// PUT replaces the whole resource, so omitting accountId clears it again.
	rec := do(r, http.MethodPut, "/api/v1/budgets/1", `{"projectId":1,"accountId":4,"amount":"100.00","period":"Mensal"}`)
	var withAccount Budget
	_ = json.Unmarshal(rec.Body.Bytes(), &withAccount)
	if rec.Code != http.StatusOK || withAccount.AccountID == nil || *withAccount.AccountID != 4 {
		t.Fatalf("attach account: got %d accountId %v", rec.Code, withAccount.AccountID)
	}

	rec = do(r, http.MethodPut, "/api/v1/budgets/1", `{"projectId":1,"amount":"100.00","period":"Mensal"}`)
	var cleared Budget
	_ = json.Unmarshal(rec.Body.Bytes(), &cleared)
	if rec.Code != http.StatusOK || cleared.AccountID != nil {
		t.Fatalf("clear account: got %d accountId %v", rec.Code, cleared.AccountID)
	}
}

func TestBudgetConflictOnSameProjectAndPeriod(t *testing.T) {
	r := newTestRouter(newFakeStore())
	body := `{"projectId":1,"accountId":1,"amount":"40000.00","period":"Mensal"}`

	if rec := do(r, http.MethodPost, "/api/v1/budgets", body); rec.Code != http.StatusCreated {
		t.Fatalf("first create: got %d", rec.Code)
	}
	if rec := do(r, http.MethodPost, "/api/v1/budgets", body); rec.Code != http.StatusConflict {
		t.Fatalf("duplicate project+period: got %d, body %s", rec.Code, rec.Body)
	}
	// Same project, different period is fine.
	other := `{"projectId":1,"accountId":1,"amount":"40000.00","period":"Anual"}`
	if rec := do(r, http.MethodPost, "/api/v1/budgets", other); rec.Code != http.StatusCreated {
		t.Fatalf("same project other period: got %d, body %s", rec.Code, rec.Body)
	}
}

func TestBudgetListFilter(t *testing.T) {
	r := newTestRouter(newFakeStore())
	do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":5,"amount":"100.00","period":"Mensal"}`)
	do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":2,"amount":"200.00","period":"Anual"}`)

	cases := []struct {
		query string
		want  int
	}{
		{"", 2},
		{"?projectId=1", 1},
		{"?projectId=99", 0},
		{"?period=Anual", 1},
		{"?accountId=5", 1},
		{"?accountId=99", 0},
		{"?projectId=1&period=Anual", 0},
	}
	for _, tc := range cases {
		rec := do(r, http.MethodGet, "/api/v1/budgets"+tc.query, "")
		var list []Budget
		_ = json.Unmarshal(rec.Body.Bytes(), &list)
		if rec.Code != http.StatusOK || len(list) != tc.want {
			t.Fatalf("filter %q: got %d with %d items, want %d", tc.query, rec.Code, len(list), tc.want)
		}
	}
}

func TestBudgetValidation(t *testing.T) {
	r := newTestRouter(newFakeStore())

	cases := []struct {
		name, method, path, body string
		want                     int
	}{
		{"missing projectId", http.MethodPost, "/api/v1/budgets", `{"accountId":1,"amount":"10.00","period":"Mensal"}`, http.StatusBadRequest},
		{"projectId zero", http.MethodPost, "/api/v1/budgets", `{"projectId":0,"accountId":1,"amount":"10.00","period":"Mensal"}`, http.StatusBadRequest},
		{"accountId zero", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":0,"amount":"10.00","period":"Mensal"}`, http.StatusBadRequest},
		{"missing period", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":1,"amount":"10.00"}`, http.StatusBadRequest},
		{"invalid period", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":1,"amount":"10.00","period":"Trimestral"}`, http.StatusBadRequest},
		{"negative amount", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":1,"amount":"-10.00","period":"Mensal"}`, http.StatusBadRequest},
		{"amount with 3 decimals", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":1,"amount":"10.123","period":"Mensal"}`, http.StatusBadRequest},
		{"amount not numeric", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":1,"amount":"abc","period":"Mensal"}`, http.StatusBadRequest},
		{"amount too many digits", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":1,"amount":"1234567890123","period":"Mensal"}`, http.StatusBadRequest},
		{"malformed json", http.MethodPost, "/api/v1/budgets", `{`, http.StatusBadRequest},
		{"invalid id", http.MethodGet, "/api/v1/budgets/abc", "", http.StatusBadRequest},
		{"invalid filter projectId", http.MethodGet, "/api/v1/budgets?projectId=abc", "", http.StatusBadRequest},
		{"invalid filter period", http.MethodGet, "/api/v1/budgets?period=Trimestral", "", http.StatusBadRequest},
		{"get missing", http.MethodGet, "/api/v1/budgets/99", "", http.StatusNotFound},
		{"update missing", http.MethodPut, "/api/v1/budgets/99", `{"projectId":1,"accountId":1,"amount":"10.00","period":"Mensal"}`, http.StatusNotFound},
		{"delete missing", http.MethodDelete, "/api/v1/budgets/99", "", http.StatusNotFound},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if rec := do(r, tc.method, tc.path, tc.body); rec.Code != tc.want {
				t.Fatalf("got %d, want %d (body %s)", rec.Code, tc.want, rec.Body)
			}
		})
	}
}

func TestBudgetItemCRUD(t *testing.T) {
	r := newTestRouter(newFakeStore())
	if rec := do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":1,"amount":"40000.00","period":"Mensal"}`); rec.Code != http.StatusCreated {
		t.Fatalf("create budget: got %d", rec.Code)
	}

	rec := do(r, http.MethodPost, "/api/v1/budgets/1/items", `{"categoryId":3,"amount":"12000.00","notes":"  Material didatico  "}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create item: got %d, body %s", rec.Code, rec.Body)
	}
	var created Item
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.BudgetID != 1 || created.CategoryID != 3 || created.Notes != "Material didatico" {
		t.Fatalf("unexpected created item: %+v", created)
	}

	if rec := do(r, http.MethodGet, "/api/v1/budgets/1/items/3", ""); rec.Code != http.StatusOK {
		t.Fatalf("get item: got %d", rec.Code)
	}

	rec = do(r, http.MethodGet, "/api/v1/budgets/1/items", "")
	var list []Item
	_ = json.Unmarshal(rec.Body.Bytes(), &list)
	if rec.Code != http.StatusOK || len(list) != 1 {
		t.Fatalf("list items: got %d, %d items", rec.Code, len(list))
	}

	rec = do(r, http.MethodPut, "/api/v1/budgets/1/items/3", `{"amount":"15000.00","notes":"revisado"}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "15000.00") {
		t.Fatalf("update item: got %d, body %s", rec.Code, rec.Body)
	}

	if rec := do(r, http.MethodDelete, "/api/v1/budgets/1/items/3", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("delete item: got %d", rec.Code)
	}
	if rec := do(r, http.MethodGet, "/api/v1/budgets/1/items/3", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("get item after delete: got %d", rec.Code)
	}
}

func TestBudgetItemSumIsNotCapped(t *testing.T) {
	r := newTestRouter(newFakeStore())
	do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":1,"amount":"1000.00","period":"Mensal"}`)

	// Deliberate: items may exceed the budget total. Over-allocation is a display
	// concern for the consumer, not a rejection here.
	if rec := do(r, http.MethodPost, "/api/v1/budgets/1/items", `{"categoryId":1,"amount":"900.00"}`); rec.Code != http.StatusCreated {
		t.Fatalf("first item: got %d", rec.Code)
	}
	if rec := do(r, http.MethodPost, "/api/v1/budgets/1/items", `{"categoryId":2,"amount":"900.00"}`); rec.Code != http.StatusCreated {
		t.Fatalf("over-allocating item should be accepted: got %d, body %s", rec.Code, rec.Body)
	}
}

func TestBudgetItemValidation(t *testing.T) {
	r := newTestRouter(newFakeStore())
	do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":1,"amount":"1000.00","period":"Mensal"}`)
	do(r, http.MethodPost, "/api/v1/budgets/1/items", `{"categoryId":1,"amount":"100.00"}`)

	cases := []struct {
		name, method, path, body string
		want                     int
	}{
		{"duplicate category", http.MethodPost, "/api/v1/budgets/1/items", `{"categoryId":1,"amount":"50.00"}`, http.StatusConflict},
		{"missing categoryId", http.MethodPost, "/api/v1/budgets/1/items", `{"amount":"50.00"}`, http.StatusBadRequest},
		{"invalid amount", http.MethodPost, "/api/v1/budgets/1/items", `{"categoryId":9,"amount":"-1"}`, http.StatusBadRequest},
		{"zero amount allowed", http.MethodPost, "/api/v1/budgets/1/items", `{"categoryId":9,"amount":"0"}`, http.StatusCreated},
		{"unknown budget", http.MethodPost, "/api/v1/budgets/99/items", `{"categoryId":1,"amount":"50.00"}`, http.StatusUnprocessableEntity},
		{"invalid categoryId in path", http.MethodGet, "/api/v1/budgets/1/items/abc", "", http.StatusBadRequest},
		{"get missing item", http.MethodGet, "/api/v1/budgets/1/items/99", "", http.StatusNotFound},
		{"update missing item", http.MethodPut, "/api/v1/budgets/1/items/99", `{"amount":"50.00"}`, http.StatusNotFound},
		{"delete missing item", http.MethodDelete, "/api/v1/budgets/1/items/99", "", http.StatusNotFound},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if rec := do(r, tc.method, tc.path, tc.body); rec.Code != tc.want {
				t.Fatalf("got %d, want %d (body %s)", rec.Code, tc.want, rec.Body)
			}
		})
	}
}
