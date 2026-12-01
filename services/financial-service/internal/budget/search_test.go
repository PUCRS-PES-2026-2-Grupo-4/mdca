package budget

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

// The golden numbers below are the mock's (mocks/handlers/orcamentos.test.ts),
// whose clock is pinned to 2026-08-25. Explicit `month` params keep them stable
// on any run date; the routes that answer with the *current* month (POST/PUT
// cards) are fed by a row dated date.Today() so their card math stays pinned.

func txRow(id int64, kind, status string, reais int64, day string, projectID int64) finance.TxRow {
	return finance.TxRow{ID: id, Type: kind, Status: status, AmountCents: reais * 100, Date: day, ProjectID: projectID}
}

// seedRows mirrors the transactions behind the mock seed (semente.ts) for the
// four budgeted projects, plus two deliberate twists: a cancelled expense on
// project 3 (must never move the card) and a paid expense dated today (keeps
// the POST/PUT goldens independent from the wall clock).
func seedRows() []finance.TxRow {
	return []finance.TxRow{
		// project 1 — Reforço Escolar
		txRow(90, finance.TypeEntrada, finance.StatusPago, 15000, "2026-08-20", 1),
		txRow(86, finance.TypeEntrada, finance.StatusPago, 8000, "2026-08-08", 1),
		txRow(85, finance.TypePlanejado, finance.StatusPendente, 5600, "2026-08-30", 1),
		txRow(80, finance.TypeEntrada, finance.StatusPago, 25000, "2026-08-10", 1),
		txRow(75, finance.TypeEntrada, finance.StatusPago, 25000, "2026-07-10", 1),
		txRow(72, finance.TypeEntrada, finance.StatusPendente, 8000, "2026-09-05", 1),
		txRow(71, finance.TypePlanejado, finance.StatusPendente, 4500, "2026-09-25", 1),
		// project 2 — Futsal Comunitário
		txRow(88, finance.TypeEntrada, finance.StatusPago, 42000, "2026-08-15", 2),
		txRow(84, finance.TypePlanejado, finance.StatusPendente, 3200, "2026-08-28", 2),
		// project 3 — Inclusão Digital
		txRow(91, finance.TypeSaida, finance.StatusPago, 28500, "2026-08-22", 3),
		txRow(77, finance.TypeEntrada, finance.StatusPendente, 8000, "2026-08-24", 3),
		txRow(81, finance.TypeSaida, finance.StatusCancelado, 2800, "2026-08-14", 3),
		// project 4 — Saúde em Movimento
		txRow(78, finance.TypePlanejado, finance.StatusPendente, 1800, "2026-08-26", 4),
		// current month, project 3 — see the comment above seedRows
		txRow(999, finance.TypeSaida, finance.StatusPago, 28500, date.Today().String(), 3),
	}
}

func seedWorldWith(t *testing.T, projects Projects) (*fakeStore, *fakeTxReader, *gin.Engine) {
	t.Helper()
	store := newFakeStore()
	for _, b := range []Budget{
		{ProjectID: 1, Amount: "50000.00", Period: "Mensal"},
		{ProjectID: 2, Amount: "30000.00", Period: "Mensal"},
		{ProjectID: 3, Amount: "40000.00", Period: "Mensal"},
		{ProjectID: 4, Amount: "25000.00", Period: "Mensal"},
	} {
		budget := b
		if err := store.Create(context.Background(), &budget); err != nil {
			t.Fatal(err)
		}
	}
	txs := &fakeTxReader{rows: seedRows()}
	return store, txs, newTestRouterWith(store, txs, projects)
}

func seedWorld(t *testing.T) (*fakeStore, *fakeTxReader, *gin.Engine) {
	t.Helper()
	return seedWorldWith(t, seedProjects())
}

func search(t *testing.T, r http.Handler, query string) (int, finance.BudgetSearchResponseDTO) {
	t.Helper()
	rec := do(r, http.MethodGet, "/api/v1/budgets/search"+query, "")
	var out finance.BudgetSearchResponseDTO
	if rec.Code == http.StatusOK {
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatalf("decode search %q: %v (%s)", query, err, rec.Body)
		}
	}
	return rec.Code, out
}

func onlyCard(t *testing.T, body finance.BudgetSearchResponseDTO) finance.BudgetCardDTO {
	t.Helper()
	if len(body.Budgets) != 1 {
		t.Fatalf("want exactly 1 card, got %d (%+v)", len(body.Budgets), body.Budgets)
	}
	return body.Budgets[0]
}

func setAmount(t *testing.T, store *fakeStore, id int64, amount string) {
	t.Helper()
	b, err := store.Get(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	b.Amount = amount
	if err := store.Update(context.Background(), b); err != nil {
		t.Fatal(err)
	}
}

// Port of "sem month usa o mês do relógio e deriva os valores das transações".
func TestBudgetSearchGoldenCards(t *testing.T) {
	_, _, r := seedWorld(t)

	code, body := search(t, r, "?month=2026-08")
	if code != http.StatusOK {
		t.Fatalf("search: got %d", code)
	}
	if body.Month != "2026-08" {
		t.Fatalf("month: got %q", body.Month)
	}
	if len(body.Budgets) != 4 {
		t.Fatalf("want 4 cards, got %d", len(body.Budgets))
	}

	want := finance.BudgetCardDTO{
		ID: 3, ProjectID: 3, ProjectName: "Inclusão Digital", Period: "Mensal",
		Amount: "40000.00", Realized: "28500.00", Planned: "0.00",
		Available: "11500.00", Income: "0.00", Expenses: "28500.00",
		Balance: "-28500.00", OverLimit: false,
	}
	if got := body.Budgets[2]; got != want {
		t.Fatalf("budget 3 card:\n got %+v\nwant %+v", got, want)
	}
	first := body.Budgets[0]
	if first.ProjectName != "Reforço Escolar" || first.Planned != "5600.00" || first.Income != "48000.00" {
		t.Fatalf("budget 1 card: %+v", first)
	}
	if body.Budgets[1].Realized != "0.00" || body.Budgets[1].Income != "42000.00" {
		t.Fatalf("budget 2 card: %+v", body.Budgets[1])
	}
	if body.Budgets[3].Planned != "1800.00" || body.Budgets[3].OverLimit {
		t.Fatalf("budget 4 card: %+v", body.Budgets[3])
	}
}

func TestBudgetSearchWithoutMonthUsesCurrentMonth(t *testing.T) {
	_, _, r := seedWorld(t)

	code, body := search(t, r, "")
	if code != http.StatusOK {
		t.Fatalf("search: got %d", code)
	}
	if body.Month != date.Today().Month() {
		t.Fatalf("month: got %q, want %q", body.Month, date.Today().Month())
	}
}

// Port of "o mês de referência muda o realizado e o planejado".
func TestBudgetSearchReferenceMonthChangesValues(t *testing.T) {
	_, _, r := seedWorld(t)

	_, july := search(t, r, "?month=2026-07")
	if len(july.Budgets) != 4 {
		t.Fatalf("want 4 cards, got %d", len(july.Budgets))
	}
	if got := july.Budgets[2]; got.Realized != "0.00" || got.Available != "40000.00" {
		t.Fatalf("july budget 3: %+v", got)
	}
	if got := july.Budgets[0]; got.Income != "25000.00" || got.Planned != "0.00" {
		t.Fatalf("july budget 1: %+v", got)
	}
}

// Port of "filtra por projeto, período e acima do limite" plus the parameter
// catalogue of mocks/handlers/parametros.ts.
func TestBudgetSearchFilters(t *testing.T) {
	store, _, r := seedWorld(t)

	code, body := search(t, r, "?projectId=1,3")
	if code != http.StatusOK || len(body.Budgets) != 2 {
		t.Fatalf("projectId filter: got %d with %d cards", code, len(body.Budgets))
	}
	if body.Budgets[0].ID != 1 || body.Budgets[1].ID != 3 {
		t.Fatalf("projectId filter order: got %d, %d", body.Budgets[0].ID, body.Budgets[1].ID)
	}

	code, body = search(t, r, "?period=Anual")
	if code != http.StatusOK || len(body.Budgets) != 0 {
		t.Fatalf("period filter: got %d with %d cards, want 0", code, len(body.Budgets))
	}
	if rec := do(r, http.MethodGet, "/api/v1/budgets/search?period=Anual", ""); !strings.Contains(rec.Body.String(), `"budgets":[]`) {
		t.Fatalf("empty result must serialise as [], got %s", rec.Body)
	}

	// Same mutation as the mock test: budget 3 now costs more than it allows.
	setAmount(t, store, 3, "20000.00")

	code, body = search(t, r, "?month=2026-08&overLimit=true")
	if code != http.StatusOK || len(body.Budgets) != 1 {
		t.Fatalf("overLimit filter: got %d with %d cards, want 1", code, len(body.Budgets))
	}
	over := body.Budgets[0]
	if over.ID != 3 || !over.OverLimit || over.Available != "-8500.00" {
		t.Fatalf("overLimit card: %+v", over)
	}

	// Only the first value decides; "false" (and absence) keep every card.
	for _, query := range []string{"?month=2026-08", "?month=2026-08&overLimit=false", "?month=2026-08&overLimit=false,true"} {
		if _, body = search(t, r, query); len(body.Budgets) != 4 {
			t.Fatalf("query %q: got %d cards, want 4", query, len(body.Budgets))
		}
	}
	if _, body = search(t, r, "?month=2026-08&overLimit=true,false"); len(body.Budgets) != 1 {
		t.Fatalf("overLimit=true,false: got %d cards, want 1 (first value wins)", len(body.Budgets))
	}
}

func TestBudgetSearchInvalidParametersAre400(t *testing.T) {
	_, _, r := seedWorld(t)

	cases := []struct {
		query, want string
	}{
		{"?month=agosto", `month inválido: "agosto". Use yyyy-mm.`},
		{"?month=", `month inválido: "". Use yyyy-mm.`},
		{"?projectId=abc", `projectId inválido: "abc".`},
		{"?period=Trimestral", `period inválido: "Trimestral". Use Mensal, Semestral, Anual.`},
		{"?overLimit=maybe", `overLimit inválido: "maybe". Use true, false.`},
	}
	for _, tc := range cases {
		rec := do(r, http.MethodGet, "/api/v1/budgets/search"+tc.query, "")
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("query %q: got %d, want 400", tc.query, rec.Code)
		}
		if message := decodeError(t, rec); message != tc.want {
			t.Fatalf("query %q: message %q, want %q", tc.query, message, tc.want)
		}
	}
}

// The window is the month, the semester or the civil year that contains the
// reference month (mock: calculos/orcamentos.ts janelaDoOrcamento).
func TestBudgetSearchWindowMath(t *testing.T) {
	store, _, r := seedWorld(t)
	for _, b := range []Budget{
		{ProjectID: 1, Amount: "100000.00", Period: "Semestral"},
		{ProjectID: 1, Amount: "150000.00", Period: "Anual"},
	} {
		budget := b
		if err := store.Create(context.Background(), &budget); err != nil {
			t.Fatal(err)
		}
	}

	// Semester containing 2026-08 is Jul–Dec: July's and August's paid
	// income plus August's and September's pending expenses.
	_, body := search(t, r, "?projectId=1&period=Semestral&month=2026-08")
	want := finance.BudgetCardDTO{
		ID: 5, ProjectID: 1, ProjectName: "Reforço Escolar", Period: "Semestral",
		Amount: "100000.00", Realized: "0.00", Planned: "10100.00",
		Available: "100000.00", Income: "73000.00", Expenses: "0.00",
		Balance: "73000.00", OverLimit: false,
	}
	if got := onlyCard(t, body); got != want {
		t.Fatalf("semester card:\n got %+v\nwant %+v", got, want)
	}

	// First semester (2026-03) is Jan–Jun: project 1 had not moved yet.
	_, body = search(t, r, "?projectId=1&period=Semestral&month=2026-03")
	if got := onlyCard(t, body); got.Income != "0.00" || got.Planned != "0.00" || got.Available != "100000.00" {
		t.Fatalf("first-semester card: %+v", got)
	}

	// Civil year 2026 holds the whole seed window.
	_, body = search(t, r, "?projectId=1&period=Anual&month=2026-08")
	want = finance.BudgetCardDTO{
		ID: 6, ProjectID: 1, ProjectName: "Reforço Escolar", Period: "Anual",
		Amount: "150000.00", Realized: "0.00", Planned: "10100.00",
		Available: "150000.00", Income: "73000.00", Expenses: "0.00",
		Balance: "73000.00", OverLimit: false,
	}
	if got := onlyCard(t, body); got != want {
		t.Fatalf("annual card:\n got %+v\nwant %+v", got, want)
	}

	// Mensal is the literal month: September only sees its own pending item.
	_, body = search(t, r, "?projectId=1&period=Mensal&month=2026-09")
	sep := onlyCard(t, body)
	if sep.Planned != "4500.00" || sep.Income != "0.00" || sep.Available != "50000.00" {
		t.Fatalf("september card: %+v", sep)
	}
	_, body = search(t, r, "?projectId=1&period=Mensal&month=2026-08")
	aug := onlyCard(t, body)
	if aug.Planned != "5600.00" || aug.Income != "48000.00" {
		t.Fatalf("august card: %+v", aug)
	}
}

// Port of "uma transação nova muda o card".
func TestBudgetSearchNewTransactionMovesCard(t *testing.T) {
	_, txs, r := seedWorld(t)
	txs.rows = append(txs.rows, txRow(93, finance.TypeSaida, finance.StatusPago, 2000, "2026-08-25", 2))

	_, body := search(t, r, "?month=2026-08")
	if len(body.Budgets) != 4 {
		t.Fatalf("want 4 cards, got %d", len(body.Budgets))
	}
	moved := body.Budgets[1]
	if moved.ID != 2 || moved.Realized != "2000.00" || moved.Available != "28000.00" {
		t.Fatalf("budget 2 after the new expense: %+v", moved)
	}
}

// Port of "cria com 201 e devolve o card; janela anual soma o ano".
func TestBudgetCreateAnswersWithCard(t *testing.T) {
	store, _, r := seedWorld(t)

	rec := do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"120000.00","period":"Anual"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", rec.Code, rec.Body)
	}
	var card finance.BudgetCardDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &card); err != nil {
		t.Fatal(err)
	}
	want := finance.BudgetCardDTO{
		ID: 5, ProjectID: 1, ProjectName: "Reforço Escolar", Period: "Anual",
		Amount: "120000.00", Realized: "0.00", Planned: "10100.00",
		Available: "120000.00", Income: "73000.00", Expenses: "0.00",
		Balance: "73000.00", OverLimit: false,
	}
	if card != want {
		t.Fatalf("created card:\n got %+v\nwant %+v", card, want)
	}
	created, err := store.Get(context.Background(), 5)
	if err != nil || created.AccountID != nil {
		t.Fatalf("create must store account_id NULL, got %v (%v)", created.AccountID, err)
	}

	code, body := search(t, r, "")
	if code != http.StatusOK || len(body.Budgets) != 5 {
		t.Fatalf("search after create: got %d with %d cards", code, len(body.Budgets))
	}

	// Port of "409 para o segundo orçamento do mesmo projeto e período".
	rec = do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"1000.00","period":"Mensal"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("duplicate: got %d, body %s", rec.Code, rec.Body)
	}
	if message := decodeError(t, rec); message != "Reforço Escolar já tem um orçamento mensal." {
		t.Fatalf("duplicate message: %q", message)
	}
	if _, body = search(t, r, ""); len(body.Budgets) != 5 {
		t.Fatalf("rejected write must not land: got %d cards", len(body.Budgets))
	}
}

// Port of the mock's body rejections, in the order validarBudgetInput applies.
func TestBudgetWriteValidationOrder(t *testing.T) {
	known := seedProjects()
	known.exists = map[int64]bool{1: true, 2: true, 3: true, 4: true, 5: true}
	store, txs, _ := seedWorldWith(t, known)
	r := newTestRouterWith(store, txs, known)

	cases := []struct {
		name, method, path, body string
		status                   int
		message                  string
	}{
		{"unknown budget beats a malformed body", http.MethodPut, "/api/v1/budgets/99", `{broken`, http.StatusNotFound, "Orçamento não encontrado."},
		{"unknown budget with a valid body", http.MethodPut, "/api/v1/budgets/99", `{"projectId":1,"amount":"1.00","period":"Mensal"}`, http.StatusNotFound, "Orçamento não encontrado."},
		{"missing projectId", http.MethodPost, "/api/v1/budgets", `{"amount":"10.00","period":"Mensal"}`, http.StatusBadRequest, "O campo Projeto é obrigatório."},
		{"projectId zero", http.MethodPost, "/api/v1/budgets", `{"projectId":0,"amount":"10.00","period":"Mensal"}`, http.StatusBadRequest, "O campo Projeto é obrigatório."},
		{"projectId as string", http.MethodPost, "/api/v1/budgets", `{"projectId":"1","amount":"10.00","period":"Mensal"}`, http.StatusBadRequest, "O campo Projeto é obrigatório."},
		{"unknown project", http.MethodPost, "/api/v1/budgets", `{"projectId":99,"amount":"10.00","period":"Mensal"}`, http.StatusUnprocessableEntity, "Projeto 99 não existe."},
		{"project is checked before amount", http.MethodPost, "/api/v1/budgets", `{"projectId":99,"amount":"0.00","period":"Mensal"}`, http.StatusUnprocessableEntity, "Projeto 99 não existe."},
		{"zero amount", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"0.00","period":"Mensal"}`, http.StatusBadRequest, badAmountMessage},
		{"garbage amount", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"mil","period":"Mensal"}`, http.StatusBadRequest, badAmountMessage},
		{"amount is checked before period", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"0.00","period":"Diário"}`, http.StatusBadRequest, badAmountMessage},
		{"invalid period", http.MethodPost, "/api/v1/budgets", `{"projectId":1,"amount":"10.00","period":"Diário"}`, http.StatusBadRequest, "Período inválido. Use Mensal, Semestral, Anual."},
		{"null body", http.MethodPost, "/api/v1/budgets", `null`, http.StatusBadRequest, "Corpo inválido."},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := do(r, tc.method, tc.path, tc.body)
			if rec.Code != tc.status {
				t.Fatalf("got %d, want %d (body %s)", rec.Code, tc.status, rec.Body)
			}
			if message := decodeError(t, rec); message != tc.message {
				t.Fatalf("message %q, want %q", message, tc.message)
			}
		})
	}
}

// Port of "edita e recalcula o disponível e o alerta" +
// "editar não conflita consigo mesmo, mas conflita com outro".
func TestBudgetUpdateAnswersWithCard(t *testing.T) {
	store, _, r := seedWorld(t)

	rec := do(r, http.MethodPut, "/api/v1/budgets/3", `{"projectId":3,"amount":"20000.00","period":"Mensal"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("update: got %d, body %s", rec.Code, rec.Body)
	}
	var card finance.BudgetCardDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &card); err != nil {
		t.Fatal(err)
	}
	want := finance.BudgetCardDTO{
		ID: 3, ProjectID: 3, ProjectName: "Inclusão Digital", Period: "Mensal",
		Amount: "20000.00", Realized: "28500.00", Planned: "0.00",
		Available: "-8500.00", Income: "0.00", Expenses: "28500.00",
		Balance: "-28500.00", OverLimit: true,
	}
	if card != want {
		t.Fatalf("updated card:\n got %+v\nwant %+v", card, want)
	}

	rec = do(r, http.MethodPut, "/api/v1/budgets/1", `{"projectId":1,"amount":"60000.00","period":"Mensal"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("self edit: got %d, body %s", rec.Code, rec.Body)
	}

	rec = do(r, http.MethodPut, "/api/v1/budgets/1", `{"projectId":2,"amount":"60000.00","period":"Mensal"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("conflicting edit: got %d, body %s", rec.Code, rec.Body)
	}
	if message := decodeError(t, rec); message != "Futsal Comunitário já tem um orçamento mensal." {
		t.Fatalf("conflict message: %q", message)
	}

	kept, err := store.Get(context.Background(), 1)
	if err != nil || kept.ProjectID != 1 || kept.Amount != "60000.00" {
		t.Fatalf("the rejected edit must not land: %+v (%v)", kept, err)
	}

	// When management cannot name the project the 409 still identifies it
	// (mock: conflito falls back to "Projeto <id>").
	noNames := &fakeProjects{}
	r = newTestRouterWith(store, &fakeTxReader{}, noNames)
	rec = do(r, http.MethodPost, "/api/v1/budgets", `{"projectId":2,"amount":"1.00","period":"Mensal"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("anonymous conflict: got %d, body %s", rec.Code, rec.Body)
	}
	if message := decodeError(t, rec); message != "Projeto 2 já tem um orçamento mensal." {
		t.Fatalf("anonymous conflict message: %q", message)
	}
}

// A failing transaction read surfaces as the 500 envelope, not a crash.
func TestBudgetSearchTransactionFailureIs500(t *testing.T) {
	store, _, _ := seedWorld(t)
	r := newTestRouterWith(store, &fakeTxReader{err: errors.New("db down")}, seedProjects())

	rec := do(r, http.MethodGet, "/api/v1/budgets/search", "")
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("got %d, want 500 (body %s)", rec.Code, rec.Body)
	}
	if message := decodeError(t, rec); message != "erro interno do servidor" {
		t.Fatalf("message: %q", message)
	}
}
