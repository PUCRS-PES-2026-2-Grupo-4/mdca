package page

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/management"
	"github.com/gin-gonic/gin"
)

type fakePartnersStore struct {
	partners     []PartnerRow
	transactions []PartnerTxRow
	partnersErr  error
	txErr        error
}

func (f *fakePartnersStore) ListPartners(ctx context.Context) ([]PartnerRow, error) {
	if f.partnersErr != nil {
		return nil, f.partnersErr
	}
	return f.partners, nil
}

func (f *fakePartnersStore) ListPartnerTransactions(ctx context.Context) ([]PartnerTxRow, error) {
	if f.txErr != nil {
		return nil, f.txErr
	}
	return f.transactions, nil
}

// mockProjects is the frontend mock's project list ("Geral" first).
var mockProjects = []management.Project{
	{ID: 5, Name: "Geral"},
	{ID: 1, Name: "Reforço Escolar"},
	{ID: 2, Name: "Futsal Comunitário"},
	{ID: 3, Name: "Inclusão Digital"},
	{ID: 4, Name: "Saúde em Movimento"},
}

// mockPartnersStore is the frontend mock's seed: the five partners and every
// transaction linked to one (services/frontend/src/mocks/semente.ts).
func mockPartnersStore() *fakePartnersStore {
	return &fakePartnersStore{
		partners: []PartnerRow{
			{ID: 1, Name: "Parceiro A"},
			{ID: 2, Name: "Igreja São José"},
			{ID: 3, Name: "Empresa Beta Ltda"},
			{ID: 4, Name: "Instituto Horizonte"},
			{ID: 5, Name: "Maria Oliveira (PF)"},
		},
		transactions: []PartnerTxRow{
			{ID: 72, PartnerID: 4, Type: "entrada", Status: "pendente", Description: "Doação — Instituto Horizonte", Amount: "8000.00", Date: "2026-09-05", ProjectID: 1, RecurrenceFreq: strptr("mensal")},
			{ID: 77, PartnerID: 4, Type: "entrada", Status: "pendente", Description: "Doação — Instituto Horizonte", Amount: "8000.00", Date: "2026-08-24", ProjectID: 3},
			{ID: 90, PartnerID: 1, Type: "entrada", Status: "pago", Description: "Doação mensal — Parceiro A", Amount: "15000.00", Date: "2026-08-20", ProjectID: 1, RecurrenceFreq: strptr("mensal")},
			{ID: 88, PartnerID: 3, Type: "entrada", Status: "pago", Description: "Patrocínio Projeto Futsal", Amount: "42000.00", Date: "2026-08-15", ProjectID: 2},
			{ID: 83, PartnerID: 2, Type: "entrada", Status: "pago", Description: "Doação semanal — Igreja São José", Amount: "1200.00", Date: "2026-08-05", ProjectID: 5, RecurrenceFreq: strptr("semanal")},
		},
	}
}

func newParceirosRouter(store PartnersStore, projects Projects, today string) *gin.Engine {
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	h := NewParceirosHandler(store, projects)
	h.today = func() date.Date { return date.MustParse(today) }
	h.RegisterRoutes(engine.Group("/api/v1"))
	return engine
}

func getParceiros(t *testing.T, router http.Handler) PartnerPageResponseDTO {
	t.Helper()
	resp := httptest.NewRecorder()
	router.ServeHTTP(resp, httptest.NewRequest(http.MethodGet, "/api/v1/pages/parceiros", nil))
	if resp.Code != http.StatusOK {
		t.Fatalf("want 200, got %d (body %s)", resp.Code, resp.Body)
	}
	var body PartnerPageResponseDTO
	if err := json.Unmarshal(resp.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	return body
}

func findPartner(t *testing.T, body PartnerPageResponseDTO, id int64) PartnerPageItemDTO {
	t.Helper()
	for _, p := range body.Partners {
		if p.ID == id {
			return p
		}
	}
	t.Fatalf("partner %d missing from %+v", id, body.Partners)
	return PartnerPageItemDTO{}
}

// TestParceirosGolden pins the whole JSON for the mock seed: the numbers of
// services/frontend/src/mocks/handlers/parceiros.test.ts, plus the contact
// fields the backend answers for a partner registered by name only.
func TestParceirosGolden(t *testing.T) {
	router := newParceirosRouter(mockPartnersStore(), &fakeProjects{projects: mockProjects}, "2026-08-25")
	resp := httptest.NewRecorder()
	router.ServeHTTP(resp, httptest.NewRequest(http.MethodGet, "/api/v1/pages/parceiros", nil))
	if resp.Code != http.StatusOK {
		t.Fatalf("want 200, got %d", resp.Code)
	}

	months := func(august string) string {
		return `[{"month":"2026-03","amount":"0.00"},{"month":"2026-04","amount":"0.00"},` +
			`{"month":"2026-05","amount":"0.00"},{"month":"2026-06","amount":"0.00"},` +
			`{"month":"2026-07","amount":"0.00"},{"month":"2026-08","amount":"` + august + `"}]`
	}
	contact := `"type":"Outro","email":"","phone":"",`
	want := `{"partners":[` +
		`{"id":1,"name":"Parceiro A",` + contact + `"recurring":true,"total":"15000.00","contributions":1,` +
		`"lastContribution":"2026-08-20","projects":["Reforço Escolar"],"contributionsByMonth":` + months("15000.00") + `,` +
		`"history":[{"id":90,"description":"Doação mensal — Parceiro A","amount":"15000.00","date":"2026-08-20"}]},` +
		`{"id":2,"name":"Igreja São José",` + contact + `"recurring":true,"total":"1200.00","contributions":1,` +
		`"lastContribution":"2026-08-05","projects":["Geral"],"contributionsByMonth":` + months("1200.00") + `,` +
		`"history":[{"id":83,"description":"Doação semanal — Igreja São José","amount":"1200.00","date":"2026-08-05"}]},` +
		`{"id":3,"name":"Empresa Beta Ltda",` + contact + `"recurring":false,"total":"42000.00","contributions":1,` +
		`"lastContribution":"2026-08-15","projects":["Futsal Comunitário"],"contributionsByMonth":` + months("42000.00") + `,` +
		`"history":[{"id":88,"description":"Patrocínio Projeto Futsal","amount":"42000.00","date":"2026-08-15"}]},` +
		`{"id":4,"name":"Instituto Horizonte",` + contact + `"recurring":false,"total":"0.00","contributions":0,` +
		`"lastContribution":null,"projects":[],"contributionsByMonth":` + months("0.00") + `,"history":[]},` +
		`{"id":5,"name":"Maria Oliveira (PF)",` + contact + `"recurring":false,"total":"0.00","contributions":0,` +
		`"lastContribution":null,"projects":[],"contributionsByMonth":` + months("0.00") + `,"history":[]}` +
		`]}`
	if got := resp.Body.String(); got != want {
		t.Fatalf("body mismatch\n got: %s\nwant: %s", got, want)
	}
}

func TestParceirosOnlyPaidEntradasCount(t *testing.T) {
	store := &fakePartnersStore{
		partners: []PartnerRow{{ID: 1, Name: "Doador"}},
		transactions: []PartnerTxRow{
			{ID: 1, PartnerID: 1, Type: "entrada", Status: "pago", Amount: "100.00", Date: "2026-08-01", ProjectID: 1},
			{ID: 2, PartnerID: 1, Type: "entrada", Status: "pendente", Amount: "200.00", Date: "2026-08-02", ProjectID: 2, RecurrenceFreq: strptr("mensal")},
			{ID: 3, PartnerID: 1, Type: "entrada", Status: "cancelado", Amount: "300.00", Date: "2026-08-03", ProjectID: 2, RecurrenceFreq: strptr("mensal")},
			{ID: 4, PartnerID: 1, Type: "saida", Status: "pago", Amount: "400.00", Date: "2026-08-04", ProjectID: 2, RecurrenceFreq: strptr("mensal")},
			{ID: 5, PartnerID: 1, Type: "planejado", Status: "pendente", Amount: "500.00", Date: "2026-08-05", ProjectID: 2},
		},
	}
	router := newParceirosRouter(store, &fakeProjects{projects: mockProjects}, "2026-08-25")
	p := findPartner(t, getParceiros(t, router), 1)

	if p.Total != "100.00" || p.Contributions != 1 {
		t.Fatalf("total/contributions: got %s/%d, want 100.00/1", p.Total, p.Contributions)
	}
	if p.LastContribution == nil || *p.LastContribution != "2026-08-01" {
		t.Fatalf("lastContribution: got %v", p.LastContribution)
	}
	// The recurring rows are not contributions, so they don't make it recurring.
	if p.Recurring {
		t.Fatal("recurring: only counted contributions should be considered")
	}
	if !reflect.DeepEqual(p.Projects, []string{"Reforço Escolar"}) {
		t.Fatalf("projects: got %v", p.Projects)
	}
	if len(p.History) != 1 || p.History[0].ID != 1 {
		t.Fatalf("history: got %+v", p.History)
	}
	if got := p.ContributionsByMonth[5]; got.Month != "2026-08" || got.Amount != "100.00" {
		t.Fatalf("contributionsByMonth[2026-08]: got %+v", got)
	}
}

func TestParceirosHistoryAndLastContributionOrder(t *testing.T) {
	// Out of order on purpose: the handler sorts date desc, then id desc.
	store := &fakePartnersStore{
		partners: []PartnerRow{{ID: 7, Name: "Doador"}},
		transactions: []PartnerTxRow{
			{ID: 10, PartnerID: 7, Type: "entrada", Status: "pago", Description: "antiga", Amount: "1.00", Date: "2026-05-10", ProjectID: 1},
			{ID: 11, PartnerID: 7, Type: "entrada", Status: "pago", Description: "mesmo dia, id menor", Amount: "2.00", Date: "2026-08-03", ProjectID: 2},
			{ID: 12, PartnerID: 7, Type: "entrada", Status: "pago", Description: "mesmo dia, id maior", Amount: "3.50", Date: "2026-08-03", ProjectID: 1},
			{ID: 13, PartnerID: 7, Type: "entrada", Status: "pago", Description: "meio", Amount: "4.00", Date: "2026-07-01", ProjectID: 1},
		},
	}
	router := newParceirosRouter(store, &fakeProjects{projects: mockProjects}, "2026-08-25")
	p := findPartner(t, getParceiros(t, router), 7)

	var ids []int64
	for _, h := range p.History {
		ids = append(ids, h.ID)
	}
	if !reflect.DeepEqual(ids, []int64{12, 11, 13, 10}) {
		t.Fatalf("history order: got %v, want [12 11 13 10]", ids)
	}
	if p.History[0].Amount != "3.50" || p.History[0].Description != "mesmo dia, id maior" || p.History[0].Date != "2026-08-03" {
		t.Fatalf("history item: got %+v", p.History[0])
	}
	if p.LastContribution == nil || *p.LastContribution != "2026-08-03" {
		t.Fatalf("lastContribution: got %v", p.LastContribution)
	}
	if p.Total != "10.50" || p.Contributions != 4 {
		t.Fatalf("total/contributions: got %s/%d", p.Total, p.Contributions)
	}
	// Unique names, in order of the newest contribution of each project.
	if !reflect.DeepEqual(p.Projects, []string{"Reforço Escolar", "Futsal Comunitário"}) {
		t.Fatalf("projects: got %v", p.Projects)
	}
}

func TestParceirosContributionsByMonthWindow(t *testing.T) {
	// Today is in February: the window crosses the year and ends at the
	// current month. Rows outside it still count in the total.
	store := &fakePartnersStore{
		partners: []PartnerRow{{ID: 1, Name: "Doador"}},
		transactions: []PartnerTxRow{
			{ID: 1, PartnerID: 1, Type: "entrada", Status: "pago", Amount: "10.00", Date: "2025-08-31", ProjectID: 1},
			{ID: 2, PartnerID: 1, Type: "entrada", Status: "pago", Amount: "20.00", Date: "2025-09-01", ProjectID: 1},
			{ID: 3, PartnerID: 1, Type: "entrada", Status: "pago", Amount: "30.00", Date: "2025-12-31", ProjectID: 1},
			{ID: 4, PartnerID: 1, Type: "entrada", Status: "pago", Amount: "40.00", Date: "2026-02-01", ProjectID: 1},
			{ID: 5, PartnerID: 1, Type: "entrada", Status: "pago", Amount: "5.00", Date: "2026-02-27", ProjectID: 1},
			// Dated after today but already paid: counted, like the mock does.
			{ID: 6, PartnerID: 1, Type: "entrada", Status: "pago", Amount: "1.00", Date: "2026-03-02", ProjectID: 1},
		},
	}
	router := newParceirosRouter(store, &fakeProjects{projects: mockProjects}, "2026-02-15")
	p := findPartner(t, getParceiros(t, router), 1)

	want := []MonthlyContributionDTO{
		{Month: "2025-09", Amount: "20.00"},
		{Month: "2025-10", Amount: "0.00"},
		{Month: "2025-11", Amount: "0.00"},
		{Month: "2025-12", Amount: "30.00"},
		{Month: "2026-01", Amount: "0.00"},
		{Month: "2026-02", Amount: "45.00"},
	}
	if !reflect.DeepEqual(p.ContributionsByMonth, want) {
		t.Fatalf("contributionsByMonth:\n got %+v\nwant %+v", p.ContributionsByMonth, want)
	}
	if p.Total != "106.00" || p.Contributions != 6 {
		t.Fatalf("total/contributions: got %s/%d", p.Total, p.Contributions)
	}
	if p.LastContribution == nil || *p.LastContribution != "2026-03-02" {
		t.Fatalf("lastContribution: got %v", p.LastContribution)
	}
}

func TestParceirosLastMonthsEndOfMonth(t *testing.T) {
	// Day 31 must not skip a short month.
	router := newParceirosRouter(&fakePartnersStore{partners: []PartnerRow{{ID: 1, Name: "Doador"}}}, &fakeProjects{}, "2026-08-31")
	p := findPartner(t, getParceiros(t, router), 1)
	var got []string
	for _, m := range p.ContributionsByMonth {
		got = append(got, m.Month)
	}
	if want := []string{"2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08"}; !reflect.DeepEqual(got, want) {
		t.Fatalf("months: got %v, want %v", got, want)
	}
}

func TestParceirosProjectNames(t *testing.T) {
	store := &fakePartnersStore{
		partners: []PartnerRow{{ID: 1, Name: "Doador"}},
		transactions: []PartnerTxRow{
			{ID: 3, PartnerID: 1, Type: "entrada", Status: "pago", Amount: "1.00", Date: "2026-08-03", ProjectID: 99},
			{ID: 2, PartnerID: 1, Type: "entrada", Status: "pago", Amount: "1.00", Date: "2026-08-02", ProjectID: 5},
			{ID: 1, PartnerID: 1, Type: "entrada", Status: "pago", Amount: "1.00", Date: "2026-08-01", ProjectID: 5},
		},
	}

	t.Run("unknown project is left out", func(t *testing.T) {
		router := newParceirosRouter(store, &fakeProjects{projects: mockProjects}, "2026-08-25")
		if got := findPartner(t, getParceiros(t, router), 1).Projects; !reflect.DeepEqual(got, []string{"Geral"}) {
			t.Fatalf("projects: got %v, want [Geral]", got)
		}
	})

	t.Run("management outage degrades to no names", func(t *testing.T) {
		router := newParceirosRouter(store, &fakeProjects{err: management.ErrUnavailable}, "2026-08-25")
		p := findPartner(t, getParceiros(t, router), 1)
		if p.Projects == nil || len(p.Projects) != 0 {
			t.Fatalf("projects: got %#v, want []", p.Projects)
		}
		if p.Total != "3.00" || p.Contributions != 3 {
			t.Fatalf("the rest of the page still renders: got %s/%d", p.Total, p.Contributions)
		}
	})
}

func TestParceirosEmpty(t *testing.T) {
	router := newParceirosRouter(&fakePartnersStore{}, &fakeProjects{}, "2026-08-25")
	resp := httptest.NewRecorder()
	router.ServeHTTP(resp, httptest.NewRequest(http.MethodGet, "/api/v1/pages/parceiros", nil))
	if resp.Code != http.StatusOK || resp.Body.String() != `{"partners":[]}` {
		t.Fatalf("got %d %s", resp.Code, resp.Body)
	}
}

func TestParceirosStoreErrors(t *testing.T) {
	for name, store := range map[string]*fakePartnersStore{
		"partners":     {partnersErr: errors.New("db down")},
		"transactions": {partners: []PartnerRow{{ID: 1, Name: "Doador"}}, txErr: errors.New("db down")},
	} {
		t.Run(name, func(t *testing.T) {
			router := newParceirosRouter(store, &fakeProjects{}, "2026-08-25")
			resp := httptest.NewRecorder()
			router.ServeHTTP(resp, httptest.NewRequest(http.MethodGet, "/api/v1/pages/parceiros", nil))
			if resp.Code != http.StatusInternalServerError || resp.Body.String() != `{"error":"erro interno do servidor"}` {
				t.Fatalf("got %d %s", resp.Code, resp.Body)
			}
		})
	}
}
