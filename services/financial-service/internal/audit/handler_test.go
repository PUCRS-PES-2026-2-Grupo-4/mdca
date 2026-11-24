package audit

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

type fakeStore struct {
	rows       []Row
	lastFilter Filter
}

func (s *fakeStore) Search(_ context.Context, f Filter) ([]Row, error) {
	s.lastFilter = f
	return s.rows, nil
}

func (s *fakeStore) Refs(_ context.Context, _, _, _ []int64) (Refs, error) {
	return Refs{
		Categories: map[int64]string{1: "Serviços", 2: "Doações"},
		Accounts:   map[int64]AccountRef{1: {Name: "Conta A", ProjectID: 10}, 2: {Name: "Conta B", ProjectID: 20}},
		Partners:   map[int64]string{},
	}, nil
}

type fakeProjects map[int64]string

func (p fakeProjects) Names(context.Context) map[int64]string { return p }

func ptr[T any](v T) *T { return &v }

func at(s string) time.Time {
	t, err := time.Parse(time.RFC3339, s)
	if err != nil {
		panic(err)
	}
	return t
}

func search(t *testing.T, store *fakeStore, query string) (int, SearchResponseDTO) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	router := gin.New()
	NewHandler(store, fakeProjects{10: "Projeto X", 20: "Projeto Y"}).RegisterRoutes(router.Group(""))
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/audit-log/search"+query, nil))
	var body SearchResponseDTO
	_ = json.Unmarshal(recorder.Body.Bytes(), &body)
	return recorder.Code, body
}

func sampleRows() []Row {
	return []Row{
		{
			Seq: 3, CreatedAt: at("2026-08-25T17:32:10Z"), EntityType: "transaction", EntityID: ptr("89"),
			Action: "editado", ActorID: ptr(int64(2)), ActorName: ptr("financeiro"), ActorEmail: ptr("financeiro@mdca.org"),
			Description: ptr("Licenças SaaS Ferramentas"),
			Before:      []byte(`{"id":89,"amount":4320.00,"account_id":1,"category_id":1,"notes":null,"updated_at":"a"}`),
			After:       []byte(`{"id":89,"amount":4500,"account_id":2,"category_id":2,"notes":"","updated_at":"b"}`),
		},
		{
			// budget_id only: nothing the page shows changed → dropped.
			Seq: 2, CreatedAt: at("2026-08-25T16:00:00Z"), EntityType: "transaction", EntityID: ptr("7"),
			Action: "editado", Description: ptr("Aluguel"),
			Before: []byte(`{"id":7,"budget_id":3}`), After: []byte(`{"id":7,"budget_id":null}`),
		},
		{
			Seq: 1, CreatedAt: at("2026-08-24T12:00:00Z"), EntityType: "transaction", EntityID: ptr("12"),
			Action: "excluido", ActorID: ptr(int64(1)), ActorName: ptr("admin"), ActorEmail: ptr("admin@mdca.org"),
			Description: ptr("Doação mensal — Ação"), Reason: ptr("duplicado"),
			Before: []byte(`{"id":12,"description":"Doação mensal — Ação","amount":180}`), Deleted: true,
		},
	}
}

func TestSearchShapesTheContract(t *testing.T) {
	code, body := search(t, &fakeStore{rows: sampleRows()}, "")
	if code != http.StatusOK {
		t.Fatalf("status %d", code)
	}
	if body.Count != 2 || len(body.Entries) != 2 {
		t.Fatalf("want 2 entries (no-op edit dropped), got %d", body.Count)
	}
	edit := body.Entries[0]
	if edit.ID != 3 || edit.At != "2026-08-25T14:32:10-03:00" || edit.Transaction.ID != 89 || *edit.User.ID != 2 {
		t.Fatalf("unexpected entry: %+v", edit)
	}
	want := []Change{
		{"amount", ptr("4320.00"), ptr("4500.00")},
		{"category", ptr("Serviços"), ptr("Doações")},
		{"project", ptr("Projeto X"), ptr("Projeto Y")},
		{"account", ptr("Conta A"), ptr("Conta B")},
	}
	if len(edit.Changes) != len(want) {
		t.Fatalf("changes: %+v", edit.Changes)
	}
	for i, c := range want {
		got := edit.Changes[i]
		if got.Field != c.Field || *got.From != *c.From || *got.To != *c.To {
			t.Fatalf("change %d: got %s %v→%v", i, got.Field, *got.From, *got.To)
		}
	}
	deleted := body.Entries[1]
	if !deleted.Transaction.Deleted || *deleted.Reason != "duplicado" || len(deleted.Changes) != 2 ||
		deleted.Changes[0].Field != "description" || deleted.Changes[1].To != nil || *deleted.Changes[1].From != "180.00" {
		t.Fatalf("unexpected delete entry: %+v", deleted)
	}
	if body.Totals["editado"] != 1 || body.Totals["excluido"] != 1 || body.Totals["pago"] != 0 {
		t.Fatalf("totals: %+v", body.Totals)
	}
}

func TestSearchFiltersActionAndTextButTotalsIgnoreAction(t *testing.T) {
	store := &fakeStore{rows: sampleRows()}
	_, body := search(t, store, "?action=excluido&search=ACAO&from=2026-08-01&to=2026-08-31")
	if body.Count != 1 || body.Entries[0].Action != "excluido" {
		t.Fatalf("got %+v", body.Entries)
	}
	if body.Totals["excluido"] != 1 || body.Totals["editado"] != 0 {
		t.Fatalf("totals: %+v", body.Totals)
	}
	if store.lastFilter != (Filter{Domain: "financeiro", From: "2026-08-01", To: "2026-08-31"}) {
		t.Fatalf("filter: %+v", store.lastFilter)
	}

	_, body = search(t, store, "?action=excluido,editado&search=financeiro")
	if body.Count != 1 || body.Entries[0].ID != 3 {
		t.Fatalf("search on user: %+v", body.Entries)
	}
}

func TestSearchRejectsBadParams(t *testing.T) {
	for _, query := range []string{"?action=apagado", "?from=25/08/2026", "?to=2026-8-1", "?domain=rh"} {
		if code, _ := search(t, &fakeStore{}, query); code != http.StatusBadRequest {
			t.Errorf("%s: status %d, want 400", query, code)
		}
	}
}

func TestGenericChangesUseColumnNames(t *testing.T) {
	changes := GenericChanges(
		parseSnapshot([]byte(`{"cpf":"1","nome":"Ana","ativo":true,"updated_at":"x"}`)),
		parseSnapshot([]byte(`{"cpf":"1","nome":"Ana Souza","ativo":false,"updated_at":"y"}`)),
	)
	if len(changes) != 2 || changes[0].Field != "ativo" || *changes[1].To != "Ana Souza" {
		t.Fatalf("got %+v", changes)
	}
}

func TestEveryActionCarriesItsDiff(t *testing.T) {
	rows := []Row{
		{
			Seq: 2, CreatedAt: at("2026-08-25T13:00:00Z"), EntityType: "transaction", EntityID: ptr("5"),
			Action: "pago", Description: ptr("Luz"),
			Before: []byte(`{"id":5,"description":"Luz","status":"pendente","amount":90}`),
		},
		{
			Seq: 1, CreatedAt: at("2026-08-25T12:00:00Z"), EntityType: "transaction", EntityID: ptr("5"),
			Action: "criado", Description: ptr("Luz"),
			After: []byte(`{"id":5,"description":"Luz","status":"pendente","amount":90,"category_id":1,"notes":null}`),
		},
	}
	_, body := search(t, &fakeStore{rows: rows}, "")
	if body.Count != 2 {
		t.Fatalf("got %+v", body.Entries)
	}
	paid := body.Entries[0].Changes
	if len(paid) != 1 || paid[0].Field != "status" || *paid[0].From != "pendente" || *paid[0].To != "pago" {
		t.Fatalf("pago: %+v", paid)
	}
	created := body.Entries[1].Changes
	fields := []string{}
	for _, c := range created {
		if c.From != nil {
			t.Fatalf("criado has a before: %+v", c)
		}
		fields = append(fields, c.Field)
	}
	if strings.Join(fields, ",") != "description,status,amount,category" || *created[3].To != "Serviços" {
		t.Fatalf("criado: %v %+v", fields, created)
	}
}
