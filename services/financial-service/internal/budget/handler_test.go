package budget

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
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
	allowedProjects := map[int64]bool{}
	for _, id := range f.ProjectIDs {
		allowedProjects[id] = true
	}
	allowedPeriods := map[string]bool{}
	for _, period := range f.Periods {
		allowedPeriods[period] = true
	}
	out := []Budget{}
	for id := int64(1); id < s.nextID; id++ {
		b, ok := s.budgets[id]
		if !ok {
			continue
		}
		if f.ProjectID > 0 && b.ProjectID != f.ProjectID {
			continue
		}
		if len(allowedProjects) > 0 && !allowedProjects[b.ProjectID] {
			continue
		}
		if f.AccountID > 0 && (b.AccountID == nil || *b.AccountID != f.AccountID) {
			continue
		}
		if f.Period != "" && b.Period != f.Period {
			continue
		}
		if len(allowedPeriods) > 0 && !allowedPeriods[b.Period] {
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

// fakeTxReader serves a fixed transaction set, scoped to the requested
// projects like *transaction.Repository does.
type fakeTxReader struct {
	rows []finance.TxRow
	err  error
}

func (f *fakeTxReader) ListByProjects(_ context.Context, projectIDs []int64) ([]finance.TxRow, error) {
	if f.err != nil {
		return nil, f.err
	}
	wanted := make(map[int64]bool, len(projectIDs))
	for _, id := range projectIDs {
		wanted[id] = true
	}
	out := []finance.TxRow{}
	for _, row := range f.rows {
		if wanted[row.ProjectID] {
			out = append(out, row)
		}
	}
	return out, nil
}

// fakeProjects stands in for *management.Resolver. A nil exists map means
// every id is known — the resolver's degrade-to-true behaviour — while names
// fall back to "" exactly like ResolveName does.
type fakeProjects struct {
	exists map[int64]bool
	names  map[int64]string
}

func (f *fakeProjects) Exists(_ context.Context, id int64) (bool, error) {
	if f.exists == nil {
		return true, nil
	}
	return f.exists[id], nil
}

func (f *fakeProjects) ResolveName(_ context.Context, id int64) string {
	return f.names[id]
}

// seedProjects mirrors the project names of mocks/semente.ts.
func seedProjects() *fakeProjects {
	return &fakeProjects{names: map[int64]string{
		1: "Reforço Escolar",
		2: "Futsal Comunitário",
		3: "Inclusão Digital",
		4: "Saúde em Movimento",
		5: "Geral",
	}}
}

func newTestRouter(store Store) *gin.Engine {
	return newTestRouterWith(store, &fakeTxReader{}, seedProjects())
}

func newTestRouterWith(store Store, txs TxReader, projects Projects) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	NewHandler(store, txs, projects).RegisterRoutes(r.Group("/api/v1"))
	return r
}

func do(r http.Handler, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

// decodeError pulls the {"error": "..."} envelope out of a failed response.
func decodeError(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var body struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("invalid error body %q: %v", rec.Body, err)
	}
	return body.Error
}

func TestBudgetCRUD(t *testing.T) {
	r := newTestRouter(newFakeStore())

	// Writes answer with the derived card (contract 2.2), not the raw model.
	rec := do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"40000.00","period":"Mensal"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", rec.Code, rec.Body)
	}
	var created finance.BudgetCardDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.ID != 1 || created.ProjectID != 1 || created.Amount != "40000.00" || created.Period != "Mensal" {
		t.Fatalf("unexpected created card: %+v", created)
	}
	if strings.Contains(rec.Body.String(), "accountId") {
		t.Fatalf("BudgetInput has no accountId, but the card carries it: %s", rec.Body)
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
	if list[0].AccountID != nil {
		t.Fatalf("create must store account_id NULL, got %v", *list[0].AccountID)
	}

	rec = do(r, http.MethodPut, "/api/v1/budgets/1", `{"projectId":1,"accountId":7,"amount":"50000.00","period":"Anual"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("update: got %d, body %s", rec.Code, rec.Body)
	}
	var updated finance.BudgetCardDTO
	_ = json.Unmarshal(rec.Body.Bytes(), &updated)
	if updated.Amount != "50000.00" || updated.Period != "Anual" {
		t.Fatalf("unexpected updated card: %+v", updated)
	}

	if rec := do(r, http.MethodDelete, "/api/v1/budgets/1", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d", rec.Code)
	}
	if rec := do(r, http.MethodGet, "/api/v1/budgets/1", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("get after delete: got %d", rec.Code)
	}
}

// Unlike transactions (CHECK amount > 0), the schema tolerates a zero budget —
// but the input does not: the mock rejects any amount that is not greater
// than zero (validacao.ts validarBudgetInput).
func TestBudgetZeroAmountIsRejected(t *testing.T) {
	r := newTestRouter(newFakeStore())

	for _, body := range []string{
		`{"projectId":1,"amount":"0","period":"Mensal"}`,
		`{"projectId":2,"amount":"0.00","period":"Mensal"}`,
	} {
		rec := do(r, http.MethodPost, "/api/v1/budgets", body)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("zero amount %s: got %d, body %s", body, rec.Code, rec.Body)
		}
		if message := decodeError(t, rec); message != badAmountMessage {
			t.Fatalf("zero amount %s: message %q", body, message)
		}
	}
}

// The frontend shows the message as is, so it names the form field ("Valor
// total"), never the JSON one.
func TestBudgetNegativeAmountMessage(t *testing.T) {
	r := newTestRouter(newFakeStore())

	rec := do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"-1200.00","period":"Mensal"}`)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("got %d, want 400 (body %s)", rec.Code, rec.Body)
	}
	if message := decodeError(t, rec); message != "Valor total inválido. Use um valor maior que zero, como 1500.50." {
		t.Fatalf("message %q", message)
	}
}

// A write must answer with the amount as the database stores it, not with the
// string the client sent: POST "7500" and GET must not disagree on "7500.00".
func TestBudgetAmountIsReturnedAsStored(t *testing.T) {
	r := newTestRouter(newFakeStore())

	rec := do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"7500","period":"Mensal"}`)
	var created finance.BudgetCardDTO
	_ = json.Unmarshal(rec.Body.Bytes(), &created)
	if rec.Code != http.StatusCreated || created.Amount != "7500.00" {
		t.Fatalf("create: got %d amount %q, want 201 and %q", rec.Code, created.Amount, "7500.00")
	}

	rec = do(r, http.MethodPut, "/api/v1/budgets/1", `{"projectId":1,"amount":"8000","period":"Mensal"}`)
	var updated finance.BudgetCardDTO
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

// BudgetInput has no accountId (contract 2.2): creates store NULL and no write
// can attach or clear an account, so an account set out of band survives an edit.
func TestBudgetAccountIsNotAnInputField(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)

	rec := do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"accountId":9,"amount":"100.00","period":"Mensal"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", rec.Code, rec.Body)
	}
	if strings.Contains(rec.Body.String(), "accountId") {
		t.Fatalf("card must not carry accountId: %s", rec.Body)
	}
	created, err := store.Get(context.Background(), 1)
	if err != nil || created.AccountID != nil {
		t.Fatalf("create must ignore accountId and store NULL, got %v (%v)", created.AccountID, err)
	}

	five := int64(5)
	created.AccountID = &five
	if err := store.Update(context.Background(), created); err != nil {
		t.Fatal(err)
	}
	rec = do(r, http.MethodPut, "/api/v1/budgets/1", `{"projectId":1,"amount":"150.00","period":"Mensal"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("update: got %d, body %s", rec.Code, rec.Body)
	}
	kept, err := store.Get(context.Background(), 1)
	if err != nil || kept.AccountID == nil || *kept.AccountID != 5 {
		t.Fatalf("update must not touch account_id, got %v (%v)", kept.AccountID, err)
	}
}

func TestBudgetConflictOnSameProjectAndPeriod(t *testing.T) {
	r := newTestRouter(newFakeStore())
	body := `{"projectId":1,"accountId":1,"amount":"40000.00","period":"Mensal"}`

	if rec := do(r, http.MethodPost, "/api/v1/budgets", body); rec.Code != http.StatusCreated {
		t.Fatalf("first create: got %d", rec.Code)
	}
	rec := do(r, http.MethodPost, "/api/v1/budgets", body)
	if rec.Code != http.StatusConflict {
		t.Fatalf("duplicate project+period: got %d, body %s", rec.Code, rec.Body)
	}
	if message := decodeError(t, rec); message != "Reforço Escolar já tem um orçamento mensal." {
		t.Fatalf("duplicate message: %q", message)
	}
	// Same project, different period is fine.
	other := `{"projectId":1,"accountId":1,"amount":"40000.00","period":"Anual"}`
	if rec := do(r, http.MethodPost, "/api/v1/budgets", other); rec.Code != http.StatusCreated {
		t.Fatalf("same project other period: got %d, body %s", rec.Code, rec.Body)
	}
}

func TestBudgetListFilter(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)
	do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"100.00","period":"Mensal"}`)
	do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":2,"amount":"200.00","period":"Anual"}`)

	// accountId is not an input field any more, so the account filter is fed
	// by attaching one out of band.
	five := int64(5)
	first, err := store.Get(context.Background(), 1)
	if err != nil {
		t.Fatal(err)
	}
	first.AccountID = &five
	if err := store.Update(context.Background(), first); err != nil {
		t.Fatal(err)
	}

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
		{"projectId as string", http.MethodPost, "/api/v1/budgets", `{"projectId":"1","amount":"10.00","period":"Mensal"}`, http.StatusBadRequest},
		{"projectId fractional", http.MethodPost, "/api/v1/budgets", `{"projectId":1.5,"amount":"10.00","period":"Mensal"}`, http.StatusBadRequest},
		{"missing amount", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"period":"Mensal"}`, http.StatusBadRequest},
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
