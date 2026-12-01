package transaction

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/audit"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

// fakeStore is the in-memory Store the handler tests run against. It keeps
// the row order the repository promises (date desc, id desc) and gives
// Transaction(ctx, fn) real rollback semantics.
type fakeStore struct {
	transactions map[int64]Transaction
	nextID       int64
	lastFilter   Filter
	categories   map[int64]bool
	accounts     map[int64]int64 // account id -> project id
	partners     map[int64]bool
	partnerNames map[int64]string
	attachments  map[int64][]finance.AttachmentDTO
	failWith     error
	audits       []audit.Context
}

func newFakeStore() *fakeStore {
	store := &fakeStore{
		transactions: map[int64]Transaction{},
		categories:   map[int64]bool{},
		accounts:     map[int64]int64{},
		partners:     map[int64]bool{},
		partnerNames: map[int64]string{},
		attachments:  map[int64][]finance.AttachmentDTO{},
		nextID:       1,
	}
	for id := int64(1); id <= 9; id++ {
		store.categories[id] = true
		store.accounts[id] = 1
		store.partners[id] = true
	}
	return store
}

func (s *fakeStore) List(_ context.Context, f Filter) ([]DetailRow, error) {
	if s.failWith != nil {
		return nil, s.failWith
	}
	s.lastFilter = f
	rows := []DetailRow{}
	for id := int64(1); id < s.nextID; id++ {
		transaction, ok := s.transactions[id]
		if !ok || !matchesFilter(f, transaction) {
			continue
		}
		rows = append(rows, s.detail(transaction))
	}
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].Date.String() != rows[j].Date.String() {
			return rows[i].Date.String() > rows[j].Date.String()
		}
		return rows[i].ID > rows[j].ID
	})
	if f.Limit > 0 && len(rows) > f.Limit {
		rows = rows[:f.Limit]
	}
	return rows, nil
}

func (s *fakeStore) Get(_ context.Context, id int64) (*DetailRow, error) {
	if s.failWith != nil {
		return nil, s.failWith
	}
	transaction, ok := s.transactions[id]
	if !ok {
		return nil, ErrNotFound
	}
	row := s.detail(transaction)
	return &row, nil
}

func (s *fakeStore) GetForUpdate(ctx context.Context, id int64) (*DetailRow, error) {
	return s.Get(ctx, id)
}

func (s *fakeStore) Create(_ context.Context, t *Transaction) error {
	if s.failWith != nil {
		return s.failWith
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
	delete(s.attachments, id)
	return nil
}

func (s *fakeStore) ExistsCategory(_ context.Context, id int64) (bool, error) {
	return s.categories[id], nil
}

func (s *fakeStore) AccountProject(_ context.Context, id int64) (int64, bool, error) {
	projectID, ok := s.accounts[id]
	return projectID, ok, nil
}

func (s *fakeStore) ExistsPartner(_ context.Context, id int64) (bool, error) {
	return s.partners[id], nil
}

func (s *fakeStore) Attachments(_ context.Context, ids []int64) (map[int64][]finance.AttachmentDTO, error) {
	byTransaction := map[int64][]finance.AttachmentDTO{}
	for _, id := range ids {
		if files, ok := s.attachments[id]; ok {
			byTransaction[id] = append([]finance.AttachmentDTO{}, files...)
		}
	}
	return byTransaction, nil
}

func (s *fakeStore) ReassignAttachments(_ context.Context, fromTxID, toTxID int64) error {
	files, ok := s.attachments[fromTxID]
	if !ok {
		return nil
	}
	s.attachments[toTxID] = append(s.attachments[toTxID], files...)
	delete(s.attachments, fromTxID)
	return nil
}

func (s *fakeStore) ListByProjects(_ context.Context, projectIDs []int64) ([]finance.TxRow, error) {
	rows := []finance.TxRow{}
	for id := int64(1); id < s.nextID; id++ {
		transaction, ok := s.transactions[id]
		if ok && containsID(projectIDs, transaction.ProjectID) {
			rows = append(rows, toTxRow(transaction))
		}
	}
	return rows, nil
}

func (s *fakeStore) Transaction(ctx context.Context, fn func(Store) error) error {
	transactions := make(map[int64]Transaction, len(s.transactions))
	for id, t := range s.transactions {
		transactions[id] = t
	}
	attachments := make(map[int64][]finance.AttachmentDTO, len(s.attachments))
	for id, files := range s.attachments {
		attachments[id] = append([]finance.AttachmentDTO{}, files...)
	}
	nextID := s.nextID
	if err := fn(s); err != nil {
		s.transactions = transactions
		s.attachments = attachments
		s.nextID = nextID
		return err
	}
	return nil
}

func (s *fakeStore) SetAudit(_ context.Context, a audit.Context) error {
	s.audits = append(s.audits, a)
	return nil
}

func (s *fakeStore) detail(t Transaction) DetailRow {
	row := DetailRow{
		Transaction:  t,
		CategoryName: fmt.Sprintf("Categoria %d", t.CategoryID),
		AccountName:  fmt.Sprintf("Conta %d", t.AccountID),
	}
	if t.PartnerID != nil {
		name := s.partnerNames[*t.PartnerID]
		row.PartnerName = &name
	}
	return row
}

func (s *fakeStore) seed(t Transaction) int64 {
	t.ID = s.nextID
	s.nextID++
	s.transactions[t.ID] = t
	return t.ID
}

// fakeProjects mirrors *management.Resolver: existence and batch names.
type fakeProjects struct {
	known  map[int64]bool
	names  map[int64]string
	outage error
}

func newFakeProjects() *fakeProjects {
	p := &fakeProjects{known: map[int64]bool{}, names: map[int64]string{}}
	for id := int64(1); id <= 9; id++ {
		p.known[id] = true
	}
	p.names[1] = "Reforço Escolar"
	p.names[2] = "Futsal Comunitário"
	return p
}

func (p *fakeProjects) Exists(_ context.Context, id int64) (bool, error) {
	if p.outage != nil {
		return true, p.outage
	}
	return p.known[id], nil
}

func (p *fakeProjects) Names(context.Context) map[int64]string {
	if p.outage != nil {
		return map[int64]string{}
	}
	return p.names
}

func matchesFilter(f Filter, t Transaction) bool {
	if len(f.AccountIDs) > 0 && !containsID(f.AccountIDs, t.AccountID) {
		return false
	}
	if len(f.CategoryIDs) > 0 && !containsID(f.CategoryIDs, t.CategoryID) {
		return false
	}
	if len(f.ProjectIDs) > 0 && !containsID(f.ProjectIDs, t.ProjectID) {
		return false
	}
	if len(f.BudgetIDs) > 0 && !containsID(f.BudgetIDs, valueOrZero(t.BudgetID)) {
		return false
	}
	if len(f.Types) > 0 && !containsText(f.Types, t.Type) {
		return false
	}
	if len(f.Statuses) > 0 && !containsText(f.Statuses, t.Status) {
		return false
	}
	day := t.Date.String()
	if f.From != nil && day < f.From.String() {
		return false
	}
	if f.To != nil && day > f.To.String() {
		return false
	}
	return true
}

func containsID(values []int64, target int64) bool {
	for _, value := range values {
		if value == target {
			return true
		}
	}
	return false
}

func containsText(values []string, target string) bool {
	for _, value := range values {
		if value == target {
			return true
		}
	}
	return false
}

func valueOrZero(value *int64) int64 {
	if value == nil {
		return 0
	}
	return *value
}

func newTestRouter(store Store, projects ProjectResolver) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	NewHandler(store, projects).RegisterRoutes(r.Group("/api/v1"))
	return r
}

func do(r http.Handler, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

// validBody is a TransactionInput that passes every validation rule
// (contract 2.1).
const validBody = `{"type":"saida","description":"Aluguel","amount":"1500.50","date":"2026-08-22","categoryId":2,"projectId":1,"accountId":1,"status":"pendente"}`

func decodeError(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var body struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode error envelope: %v (body %s)", err, rec.Body)
	}
	return body.Error
}

func TestTransactionCRUD(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store, newFakeProjects())

	rec := do(router, http.MethodPost, "/api/v1/transactions", validBody)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", rec.Code, rec.Body)
	}
	var created finance.TransactionDetailDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.ID != 1 || created.Amount != "1500.50" || created.Date != "2026-08-22" {
		t.Fatalf("unexpected created transaction: %+v", created)
	}
	if created.Description != "Aluguel" || created.CategoryName != "Categoria 2" || created.ProjectName != "Reforço Escolar" {
		t.Fatalf("unexpected enrichment: %+v", created)
	}
	if created.Recurring || created.CancelReason != nil || len(created.Attachments) != 0 {
		t.Fatalf("unexpected defaults: %+v", created)
	}
	if created.PartnerID != nil || created.PartnerName != nil {
		t.Fatalf("partner should be null: %+v", created)
	}

	if rec := do(router, http.MethodGet, "/api/v1/transactions/1", ""); rec.Code != http.StatusOK {
		t.Fatalf("get: got %d, body %s", rec.Code, rec.Body)
	}

	rec = do(router, http.MethodGet, "/api/v1/transactions?accountId=1", "")
	var list []finance.TransactionDetailDTO
	_ = json.Unmarshal(rec.Body.Bytes(), &list)
	if rec.Code != http.StatusOK || len(list) != 1 {
		t.Fatalf("list: got %d, %d items (body %s)", rec.Code, len(list), rec.Body)
	}

	paid := strings.Replace(validBody, `"pendente"`, `"pago"`, 1)
	rec = do(router, http.MethodPut, "/api/v1/transactions/1", paid)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"status":"pago"`) {
		t.Fatalf("update: got %d, body %s", rec.Code, rec.Body)
	}

	rec = do(router, http.MethodDelete, "/api/v1/transactions/1?reason=duplicidade", "")
	if rec.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d, body %s", rec.Code, rec.Body)
	}
	rec = do(router, http.MethodGet, "/api/v1/transactions/1", "")
	if rec.Code != http.StatusNotFound || decodeError(t, rec) != msgTxNotFound {
		t.Fatalf("get after delete: got %d, body %s", rec.Code, rec.Body)
	}
}

func TestTransactionCreateExtras(t *testing.T) {
	store := newFakeStore()
	store.partnerNames[1] = "Parceiro A"
	router := newTestRouter(store, newFakeProjects())

	body := `{"type":"entrada","description":"  Rifa beneficente  ","amount":"250","date":"2026-08-25","categoryId":5,"projectId":1,"accountId":1,"status":"pago","partnerId":1,"notes":"  sorteio  ","budgetId":3,"recurrence":{"frequency":"mensal","end":{"mode":"ocorrencias","value":"6"}}}`
	rec := do(router, http.MethodPost, "/api/v1/transactions", body)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", rec.Code, rec.Body)
	}

	var created finance.TransactionDetailDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	// O mock só faz typeof check em notes: o valor não é normalizado.
	if created.Description != "Rifa beneficente" || created.Amount != "250.00" || created.Notes != "  sorteio  " {
		t.Fatalf("expected trimmed description / raw notes: %+v", created)
	}
	if created.PartnerID == nil || *created.PartnerID != 1 || created.PartnerName == nil || *created.PartnerName != "Parceiro A" {
		t.Fatalf("expected partner enrichment: %+v", created)
	}
	if !created.Recurring || created.Recurrence == nil ||
		created.Recurrence.Frequency != "mensal" ||
		created.Recurrence.End.Mode != finance.EndModeOcorrencias ||
		created.Recurrence.End.Value != "6" {
		t.Fatalf("expected recurrence block: %+v", created.Recurrence)
	}
	stored, _ := store.Get(context.Background(), created.ID)
	if stored.BudgetID == nil || *stored.BudgetID != 3 {
		t.Fatalf("budgetId should be stored: %+v", stored.BudgetID)
	}
}

func TestTransactionValidation(t *testing.T) {
	router := newTestRouter(newFakeStore(), newFakeProjects())
	with := func(old, new string) string { return strings.Replace(validBody, old, new, 1) }

	cases := []struct {
		name, body string
		want       int
		contains   string
	}{
		{"missing fields", `{"accountId":1}`, http.StatusBadRequest, "O campo Descrição é obrigatório."},
		{"empty body", ``, http.StatusBadRequest, msgBodyInvalid},
		{"null body", `null`, http.StatusBadRequest, msgBodyInvalid},
		{"malformed json", `{`, http.StatusBadRequest, msgBodyInvalid},
		{"array body", `[1]`, http.StatusBadRequest, "O campo Descrição é obrigatório."},
		{"blank description", with(`"Aluguel"`, `"   "`), http.StatusBadRequest, "O campo Descrição é obrigatório."},
		{"invalid type", with(`"saida"`, `"receita"`), http.StatusBadRequest, "Tipo inválido"},
		{"cancelado on create", with(`"pendente"`, `"cancelado"`), http.StatusBadRequest, "use POST /transactions/{id}/cancellation"},
		{"invalid status", with(`"pendente"`, `"aberto"`), http.StatusBadRequest, "Status inválido"},
		{"zero amount", with(`"1500.50"`, `"0.00"`), http.StatusBadRequest, "Valor inválido"},
		{"comma amount", with(`"1500.50"`, `"1.000,00"`), http.StatusBadRequest, "Valor inválido"},
		{"numeric amount", with(`"amount":"1500.50"`, `"amount":1000`), http.StatusBadRequest, "Valor inválido"},
		{"date format", with(`"2026-08-22"`, `"25/08/2026"`), http.StatusBadRequest, "Data inválida"},
		{"date calendar", with(`"2026-08-22"`, `"2026-13-40"`), http.StatusBadRequest, "Data inválida"},
		{"missing categoryId", with(`"categoryId":2`, `"categoryId":null`), http.StatusBadRequest, "O campo Categoria é obrigatório."},
		{"string projectId", with(`"projectId":1`, `"projectId":"1"`), http.StatusBadRequest, "O campo Projeto é obrigatório."},
		{"unknown category", with(`"categoryId":2`, `"categoryId":99`), http.StatusUnprocessableEntity, "Categoria 99 não existe."},
		{"unknown project", with(`"projectId":1`, `"projectId":99`), http.StatusUnprocessableEntity, "Projeto 99 não existe."},
		{"unknown account", with(`"accountId":1`, `"accountId":99`), http.StatusUnprocessableEntity, "Conta 99 não existe."},
		{"account from another project", with(`"projectId":1`, `"projectId":2`), http.StatusUnprocessableEntity, "Conta 1 não pertence ao projeto 2."},
		{"unknown partner", with(`"accountId":1`, `"accountId":1,"partnerId":99`), http.StatusUnprocessableEntity, "Parceiro 99 não existe."},
		{"string partner", with(`"accountId":1`, `"accountId":1,"partnerId":"1"`), http.StatusBadRequest, "O campo Parceiro é obrigatório."},
		{"bad frequency", with(`"accountId":1`, `"accountId":1,"recurrence":{"frequency":"diaria","end":{"mode":"nunca"}}`), http.StatusBadRequest, "Frequência inválida"},
		{"occurrences without value", with(`"accountId":1`, `"accountId":1,"recurrence":{"frequency":"mensal","end":{"mode":"ocorrencias"}}`), http.StatusBadRequest, "número de ocorrências"},
		{"bad end date", with(`"accountId":1`, `"accountId":1,"recurrence":{"frequency":"mensal","end":{"mode":"data","value":"amanhã"}}`), http.StatusBadRequest, "Data final inválida"},
		{"bad end mode", with(`"accountId":1`, `"accountId":1,"recurrence":{"frequency":"mensal","end":{"mode":"vezes"}}`), http.StatusBadRequest, "Término da recorrência inválido"},
	}
	for _, testCase := range cases {
		t.Run(testCase.name, func(t *testing.T) {
			rec := do(router, http.MethodPost, "/api/v1/transactions", testCase.body)
			if rec.Code != testCase.want {
				t.Fatalf("got %d, want %d (body %s)", rec.Code, testCase.want, rec.Body)
			}
			if message := decodeError(t, rec); !strings.Contains(message, testCase.contains) {
				t.Fatalf("message %q does not contain %q", message, testCase.contains)
			}
		})
	}
}

// The frontend shows the message as is ("Não foi possível salvar: ..."), so it
// names the field the user sees, never the JSON path.
func TestTransactionZeroOccurrencesMessage(t *testing.T) {
	router := newTestRouter(newFakeStore(), newFakeProjects())
	body := strings.Replace(validBody, `"accountId":1`, `"accountId":1,"recurrence":{"frequency":"mensal","end":{"mode":"ocorrencias","value":"0"}}`, 1)

	rec := do(router, http.MethodPost, "/api/v1/transactions", body)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("got %d, want 400 (body %s)", rec.Code, rec.Body)
	}
	if message := decodeError(t, rec); message != "Informe um número de ocorrências maior que zero." {
		t.Fatalf("message %q", message)
	}
}

// TestTransactionDescriptionLength pins transactions.description's
// VARCHAR(200): Postgres counts characters, so 200 multibyte characters fit
// and 201 are a 400 instead of a failed insert (500). Surrounding spaces are
// trimmed before counting, on POST and on PUT.
func TestTransactionDescriptionLength(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store, newFakeProjects())
	withDescription := func(description string) string {
		return strings.Replace(validBody, `"Aluguel"`, `"`+description+`"`, 1)
	}

	cases := []struct {
		name, description string
		want              int
	}{
		{"200 ascii", strings.Repeat("a", 200), http.StatusCreated},
		{"200 multibyte", strings.Repeat("ç", 200), http.StatusCreated},
		{"200 outside the BMP", strings.Repeat("😀", 200), http.StatusCreated},
		{"200 with surrounding spaces", "  " + strings.Repeat("ç", 200) + "  ", http.StatusCreated},
		{"201 ascii", strings.Repeat("a", 201), http.StatusBadRequest},
		{"201 multibyte", strings.Repeat("ç", 201), http.StatusBadRequest},
	}
	for _, testCase := range cases {
		t.Run("POST "+testCase.name, func(t *testing.T) {
			rec := do(router, http.MethodPost, "/api/v1/transactions", withDescription(testCase.description))
			if rec.Code != testCase.want {
				t.Fatalf("got %d, want %d (body %s)", rec.Code, testCase.want, rec.Body)
			}
			if testCase.want == http.StatusBadRequest {
				if message := decodeError(t, rec); message != msgDescriptionLong {
					t.Fatalf("message %q, want %q", message, msgDescriptionLong)
				}
				return
			}
			var created finance.TransactionDetailDTO
			if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
				t.Fatal(err)
			}
			if want := strings.TrimSpace(testCase.description); created.Description != want {
				t.Fatalf("description stored as %q, want %q", created.Description, want)
			}
		})
	}

	// The length is checked right after "required" and before type, as in the mock.
	tooLongBadType := strings.Replace(withDescription(strings.Repeat("ç", 201)), `"saida"`, `"receita"`, 1)
	if rec := do(router, http.MethodPost, "/api/v1/transactions", tooLongBadType); rec.Code != http.StatusBadRequest || decodeError(t, rec) != msgDescriptionLong {
		t.Fatalf("length before type: got %d, body %s", rec.Code, rec.Body)
	}

	id := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "10.00",
		Date: date.MustParse("2026-08-02"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Original",
	})
	path := fmt.Sprintf("/api/v1/transactions/%d", id)
	rec := do(router, http.MethodPut, path, withDescription(strings.Repeat("ç", 201)))
	if rec.Code != http.StatusBadRequest || decodeError(t, rec) != msgDescriptionLong {
		t.Fatalf("PUT 201: got %d, body %s", rec.Code, rec.Body)
	}
	if stored, _ := store.Get(context.Background(), id); stored.Description != "Original" {
		t.Fatalf("rejected PUT must not change the row: %q", stored.Description)
	}
	if rec := do(router, http.MethodPut, path, withDescription(strings.Repeat("ç", 200))); rec.Code != http.StatusOK {
		t.Fatalf("PUT 200: got %d, body %s", rec.Code, rec.Body)
	}
}

func TestTransactionUpdateRules(t *testing.T) {
	store := newFakeStore()
	cancelledID := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusCancelado, Amount: "10.00",
		Date: date.MustParse("2026-08-01"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Cancelado",
		CancelReason: strPtr("duplicidade"),
	})
	router := newTestRouter(store, newFakeProjects())

	if rec := do(router, http.MethodPut, "/api/v1/transactions/9999", validBody); rec.Code != http.StatusNotFound || decodeError(t, rec) != msgTxNotFound {
		t.Fatalf("unknown id: got %d, body %s", rec.Code, rec.Body)
	}

	rec := do(router, http.MethodPut, fmt.Sprintf("/api/v1/transactions/%d", cancelledID), validBody)
	if rec.Code != http.StatusConflict || !strings.Contains(decodeError(t, rec), "Reative antes") {
		t.Fatalf("cancelled edit: got %d, body %s", rec.Code, rec.Body)
	}

	rec = do(router, http.MethodPut, "/api/v1/transactions/9999", `{`)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("body is read after the 404: got %d", rec.Code)
	}

	// A validação passa antes, mas apontar o par para o próprio id é 400.
	rec = do(router, http.MethodPut, fmt.Sprintf("/api/v1/transactions/%d", cancelledID), strings.TrimSuffix(validBody, "}")+fmt.Sprintf(`,"pairedTransactionId":%d}`, cancelledID))
	if rec.Code != http.StatusConflict {
		t.Fatalf("cancelled row still wins: got %d", rec.Code)
	}
	activeID := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "10.00",
		Date: date.MustParse("2026-08-02"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Ativo",
	})
	rec = do(router, http.MethodPut, fmt.Sprintf("/api/v1/transactions/%d", activeID), strings.TrimSuffix(validBody, "}")+fmt.Sprintf(`,"pairedTransactionId":%d}`, activeID))
	if rec.Code != http.StatusBadRequest || decodeError(t, rec) != "um lançamento não pode ser par dele mesmo" {
		t.Fatalf("self pair: got %d, body %s", rec.Code, rec.Body)
	}
}

func TestDeleteRequiresReason(t *testing.T) {
	store := newFakeStore()
	id := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "10.00",
		Date: date.MustParse("2026-08-01"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "A excluir",
	})
	router := newTestRouter(store, newFakeProjects())
	path := fmt.Sprintf("/api/v1/transactions/%d", id)

	for _, query := range []string{"", "?reason=", "?reason=%20%20"} {
		rec := do(router, http.MethodDelete, path+query, "")
		if rec.Code != http.StatusBadRequest || decodeError(t, rec) != msgDeleteReasonReq {
			t.Fatalf("delete without reason %q: got %d, body %s", query, rec.Code, rec.Body)
		}
	}
	if _, err := store.Get(context.Background(), id); err != nil {
		t.Fatalf("row must survive a rejected delete: %v", err)
	}

	if rec := do(router, http.MethodDelete, fmt.Sprintf("/api/v1/transactions/9999?reason=x"), ""); rec.Code != http.StatusNotFound {
		t.Fatalf("unknown id wins over the reason: got %d", rec.Code)
	}

	if rec := do(router, http.MethodDelete, path+"?reason=lan%C3%A7ado%20em%20duplicidade", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d, body %s", rec.Code, rec.Body)
	}
	if _, err := store.Get(context.Background(), id); !errors.Is(err, ErrNotFound) {
		t.Fatalf("row should be gone: %v", err)
	}
}

func TestCancelAndReactivate(t *testing.T) {
	store := newFakeStore()
	active := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPago, Amount: "10.00",
		Date: date.MustParse("2026-08-01"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Ativo",
	})
	cancelled := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusCancelado, Amount: "20.00",
		Date: date.MustParse("2026-08-02"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Cancelado",
		CancelReason: strPtr("motivo"),
	})
	router := newTestRouter(store, newFakeProjects())

	activePath := fmt.Sprintf("/api/v1/transactions/%d/cancellation", active)
	cancelledPath := fmt.Sprintf("/api/v1/transactions/%d/cancellation", cancelled)

	if rec := do(router, http.MethodPost, activePath, `{}`); rec.Code != http.StatusBadRequest || decodeError(t, rec) != msgDeleteReasonReq {
		t.Fatalf("reason required: got %d, body %s", rec.Code, rec.Body)
	}
	if rec := do(router, http.MethodPost, activePath, `{"reason":"  "}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("blank reason: got %d", rec.Code)
	}
	if rec := do(router, http.MethodPost, activePath, `{"reason":" duplicidade "}`); rec.Code != http.StatusOK {
		t.Fatalf("cancel: got %d, body %s", rec.Code, rec.Body)
	}
	row, _ := store.Get(context.Background(), active)
	if row.Status != finance.StatusCancelado || row.CancelReason == nil || *row.CancelReason != "duplicidade" {
		t.Fatalf("expected cancelled row: %+v", row.Transaction)
	}

	rec := do(router, http.MethodPost, activePath, `{"reason":"de novo"}`)
	if rec.Code != http.StatusConflict || decodeError(t, rec) != msgCancelAlready {
		t.Fatalf("repeat cancel: got %d, body %s", rec.Code, rec.Body)
	}
	if rec := do(router, http.MethodPost, "/api/v1/transactions/9999/cancellation", `{"reason":"x"}`); rec.Code != http.StatusNotFound {
		t.Fatalf("unknown id: got %d", rec.Code)
	}

	rec = do(router, http.MethodDelete, cancelledPath, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("reactivate: got %d, body %s", rec.Code, rec.Body)
	}
	row, _ = store.Get(context.Background(), cancelled)
	if row.Status != finance.StatusPendente || row.CancelReason != nil {
		t.Fatalf("expected reactivated row: %+v", row.Transaction)
	}
	// cancelledPath agora está pendente: reativar de novo é 409.
	rec = do(router, http.MethodDelete, cancelledPath, "")
	if rec.Code != http.StatusConflict || decodeError(t, rec) != msgReactivateNot {
		t.Fatalf("reactivate an active row: got %d, body %s", rec.Code, rec.Body)
	}
	// activePath segue cancelada (cancelada acima): a reativação dela vale 200.
	rec = do(router, http.MethodDelete, activePath, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("reactivate the cancelled row: got %d, body %s", rec.Code, rec.Body)
	}
	row, _ = store.Get(context.Background(), active)
	if row.Status != finance.StatusPendente {
		t.Fatalf("expected reactivated row: %+v", row.Transaction)
	}
	if rec := do(router, http.MethodDelete, "/api/v1/transactions/9999/cancellation", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("unknown id: got %d", rec.Code)
	}
}

func TestPaymentConsumesStandalonePending(t *testing.T) {
	store := newFakeStore()
	id := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "1800.00",
		Date: date.MustParse("2026-08-25"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Oficina de teatro — Materiais",
	})
	store.attachments[id] = []finance.AttachmentDTO{{ID: 1, Name: "orcamento.pdf"}}
	router := newTestRouter(store, newFakeProjects())

	rec := do(router, http.MethodPost, fmt.Sprintf("/api/v1/transactions/%d/payment", id), `{}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("payment: got %d, body %s", rec.Code, rec.Body)
	}
	var response finance.PaymentResponseDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if response.Pending != nil {
		t.Fatalf("standalone pending must be consumed: %+v", response.Pending)
	}
	if response.Transaction.ID == id || response.Transaction.Status != finance.StatusPago {
		t.Fatalf("expected a new paid transaction: %+v", response.Transaction)
	}
	if response.Transaction.Date != date.Today().String() {
		t.Fatalf("payment defaults to today: %s", response.Transaction.Date)
	}
	if len(response.Transaction.Attachments) != 1 || response.Transaction.Attachments[0].Name != "orcamento.pdf" {
		t.Fatalf("attachments must be re-pointed: %+v", response.Transaction.Attachments)
	}
	if _, err := store.Get(context.Background(), id); !errors.Is(err, ErrNotFound) {
		t.Fatalf("pending row should be gone: %v", err)
	}

	// Paying it again is a 404 — the row no longer exists.
	if rec := do(router, http.MethodPost, fmt.Sprintf("/api/v1/transactions/%d/payment", id), ``); rec.Code != http.StatusNotFound {
		t.Fatalf("second payment: got %d", rec.Code)
	}
}

func TestPaymentAdvancesRecurrence(t *testing.T) {
	store := newFakeStore()
	id := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "32000.00",
		Date: date.MustParse("2026-09-05"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Folha de pagamento",
		RecurrenceFrequency: strPtr(finance.FrequencyMensal),
		RecurrenceEndMode:   strPtr(finance.EndModeNunca),
	})
	router := newTestRouter(store, newFakeProjects())

	rec := do(router, http.MethodPost, fmt.Sprintf("/api/v1/transactions/%d/payment", id), `{"date":"2026-08-24"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("payment: got %d, body %s", rec.Code, rec.Body)
	}
	var response finance.PaymentResponseDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if response.Transaction.Status != finance.StatusPago || response.Transaction.Date != "2026-08-24" {
		t.Fatalf("paid row: %+v", response.Transaction)
	}
	if response.Pending == nil || response.Pending.ID != id || response.Pending.Status != finance.StatusPendente {
		t.Fatalf("recurring pending must survive: %+v", response.Pending)
	}
	if response.Pending.Date != "2026-10-05" || !response.Pending.Recurring {
		t.Fatalf("pending must advance one month: %+v", response.Pending)
	}
}

func TestPaymentPlannedBecomesSaida(t *testing.T) {
	store := newFakeStore()
	id := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "4000.00",
		Date: date.MustParse("2026-08-28"), Type: finance.TypePlanejado,
		CategoryID: 2, ProjectID: 1, Description: "Uniformes",
	})
	router := newTestRouter(store, newFakeProjects())

	rec := do(router, http.MethodPost, fmt.Sprintf("/api/v1/transactions/%d/payment", id), `{}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("payment: got %d, body %s", rec.Code, rec.Body)
	}
	var response finance.PaymentResponseDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if response.Transaction.Type != finance.TypeSaida {
		t.Fatalf("planejado pays as saida: %+v", response.Transaction)
	}
}

func TestPaymentErrors(t *testing.T) {
	store := newFakeStore()
	paid := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPago, Amount: "10.00",
		Date: date.MustParse("2026-08-01"), Type: finance.TypeEntrada,
		CategoryID: 1, ProjectID: 1, Description: "Já pago",
	})
	cancelled := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusCancelado, Amount: "10.00",
		Date: date.MustParse("2026-08-02"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Cancelado",
	})
	pending := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "10.00",
		Date: date.MustParse("2026-08-03"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Pendente",
	})
	router := newTestRouter(store, newFakeProjects())

	if rec := do(router, http.MethodPost, "/api/v1/transactions/9999/payment", `{}`); rec.Code != http.StatusNotFound {
		t.Fatalf("unknown id: got %d", rec.Code)
	}
	for _, id := range []int64{paid, cancelled} {
		path := fmt.Sprintf("/api/v1/transactions/%d/payment", id)
		rec := do(router, http.MethodPost, path, `{}`)
		if rec.Code != http.StatusConflict || decodeError(t, rec) != msgPayOnlyPending {
			t.Fatalf("non-pending %d: got %d, body %s", id, rec.Code, rec.Body)
		}
	}

	path := fmt.Sprintf("/api/v1/transactions/%d/payment", pending)
	rec := do(router, http.MethodPost, path, `{"date":"25/08/2026"}`)
	if rec.Code != http.StatusBadRequest || decodeError(t, rec) != msgDateInvalid {
		t.Fatalf("invalid date: got %d, body %s", rec.Code, rec.Body)
	}
	row, _ := store.Get(context.Background(), pending)
	if row.Status != finance.StatusPendente {
		t.Fatalf("rejected payment must not mutate the row: %+v", row.Transaction)
	}
}

func TestProjectNamesDegradeOnOutage(t *testing.T) {
	store := newFakeStore()
	store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPago, Amount: "10.00",
		Date: date.MustParse("2026-08-01"), Type: finance.TypeEntrada,
		CategoryID: 1, ProjectID: 1, Description: "Doação",
	})

	projects := newFakeProjects()
	projects.outage = errors.New("management-service fora")
	router := newTestRouter(store, projects)
	rec := do(router, http.MethodGet, "/api/v1/transactions/1", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("get: got %d, body %s", rec.Code, rec.Body)
	}
	if !strings.Contains(rec.Body.String(), `"projectName":""`) {
		t.Fatalf("names degrade to empty on outage: %s", rec.Body)
	}
}

func TestStoreErrorsBecome500(t *testing.T) {
	store := newFakeStore()
	store.failWith = errors.New("banco indisponível")
	router := newTestRouter(store, newFakeProjects())

	rec := do(router, http.MethodGet, "/api/v1/transactions", "")
	if rec.Code != http.StatusInternalServerError || decodeError(t, rec) != "erro interno do servidor" {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
}

func strPtr(value string) *string {
	return &value
}

// Every write tells the audit trigger what it is, scoped to the row it is
// about, before touching the table.
func TestWritesSetTheAuditContext(t *testing.T) {
	store := newFakeStore()
	id := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "10.00",
		Date: date.MustParse("2026-08-01"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Auditada",
	})
	router := newTestRouter(store, newFakeProjects())
	path := fmt.Sprintf("/api/v1/transactions/%d", id)

	steps := []struct {
		method, path, body string
		want               audit.Context
	}{
		{http.MethodPost, path + "/cancellation", `{"reason":"errado"}`, audit.Context{Action: audit.ActionCancelled, Reason: "errado", EntityID: id}},
		{http.MethodDelete, path + "/cancellation", "", audit.Context{Action: audit.ActionReactivated, EntityID: id}},
		{http.MethodPost, path + "/payment", "", audit.Context{Action: audit.ActionPaid, EntityID: id}},
	}
	for _, step := range steps {
		if rec := do(router, step.method, step.path, step.body); rec.Code != http.StatusOK {
			t.Fatalf("%s %s: got %d, body %s", step.method, step.path, rec.Code, rec.Body)
		}
		got := store.audits[len(store.audits)-1]
		if got != step.want {
			t.Fatalf("%s %s: audit context %+v, want %+v", step.method, step.path, got, step.want)
		}
	}

	other := store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPago, Amount: "5.00",
		Date: date.MustParse("2026-08-02"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Outra",
	})
	if rec := do(router, http.MethodDelete, fmt.Sprintf("/api/v1/transactions/%d?reason=duplicado", other), ""); rec.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d", rec.Code)
	}
	want := audit.Context{Action: audit.ActionDeleted, Reason: "duplicado", EntityID: other}
	if got := store.audits[len(store.audits)-1]; got != want {
		t.Fatalf("delete audit context %+v, want %+v", got, want)
	}
}
