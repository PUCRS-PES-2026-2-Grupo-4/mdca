package transaction

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

type pendingSeed struct {
	store    *fakeStore
	paid     int64
	overdue  int64
	dueToday int64
	future   int64
	cancel   int64
	today    date.Date
}

// seededPendingStore mirrors the pendencias mock: one paid row (the
// balance), three pendents in different buckets and one cancelled row that
// must disappear everywhere.
func seededPendingStore() pendingSeed {
	store := newFakeStore()
	today := date.Today()
	seed := pendingSeed{store: store, today: today}
	seed.paid = store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPago, Amount: "1000.00",
		Date: today.AddDays(-10), Type: finance.TypeEntrada,
		CategoryID: 1, ProjectID: 1, Description: "Doação de agosto",
	})
	seed.overdue = store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "300.00",
		Date: today.AddDays(-3), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Conta de luz",
	})
	seed.dueToday = store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "50.00",
		Date: today, Type: finance.TypeEntrada,
		CategoryID: 1, ProjectID: 2, Description: "Rifa",
	})
	seed.future = store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPendente, Amount: "200.00",
		Date: today.AddDays(5), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 2, Description: "Oficina de teatro",
	})
	seed.cancel = store.seed(Transaction{
		AccountID: 1, Status: finance.StatusCancelado, Amount: "999.00",
		Date: today.AddDays(2), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 1, Description: "Cancelado",
		CancelReason: strPtr("duplicidade"),
	})
	return seed
}

func pendingGet(t *testing.T, seed pendingSeed, query string) *httptest.ResponseRecorder {
	t.Helper()
	router := newTestRouter(seed.store, newFakeProjects())
	return do(router, http.MethodGet, "/api/v1/transactions/pending/search"+query, "")
}

func decodePending(t *testing.T, rec *httptest.ResponseRecorder) finance.PendingSearchResponseDTO {
	t.Helper()
	var response finance.PendingSearchResponseDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode pending response: %v (body %s)", err, rec.Body)
	}
	return response
}

func TestPendingSearchDefaults(t *testing.T) {
	seed := seededPendingStore()
	rec := pendingGet(t, seed, "")
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
	response := decodePending(t, rec)

	today := seed.today.String()
	if response.Today != today {
		t.Fatalf("today: got %q, want %q", response.Today, today)
	}
	if response.Total != 3 || len(response.Groups) != 3 {
		t.Fatalf("total/groups: %d/%d (body %s)", response.Total, len(response.Groups), rec.Body)
	}

	wantKeys := []string{"atrasadas", today, seed.today.AddDays(5).String()}
	for i, want := range wantKeys {
		if response.Groups[i].Key != want {
			t.Fatalf("group %d key: got %q, want %q", i, response.Groups[i].Key, want)
		}
	}
	if response.Groups[0].Items[0].ID != seed.overdue ||
		response.Groups[1].Items[0].ID != seed.dueToday ||
		response.Groups[2].Items[0].ID != seed.future {
		t.Fatalf("group membership: %+v", response.Groups)
	}
	if response.Groups[0].Items[0].Description != "Conta de luz" ||
		response.Groups[0].Items[0].ProjectName != "Reforço Escolar" ||
		response.Groups[0].Items[0].CategoryName != "Categoria 2" {
		t.Fatalf("summary enrichment: %+v", response.Groups[0].Items[0])
	}

	metrics := response.Metrics
	if metrics.CurrentBalance != "1000.00" || metrics.Receivable != "50.00" ||
		metrics.Payable != "500.00" || metrics.ProjectedBalance30d != "850.00" {
		t.Fatalf("metrics: %+v", metrics)
	}

	wantProjection := []finance.MilestoneDTO{
		{Milestone: "atrasadas", Balance: "700.00"},
		{Milestone: "hoje", Balance: "1000.00"},
		{Milestone: "+7d", Balance: "850.00"},
		{Milestone: "+14d", Balance: "850.00"},
		{Milestone: "+30d", Balance: "850.00"},
	}
	if len(response.Projection) != len(wantProjection) {
		t.Fatalf("projection: %+v", response.Projection)
	}
	for i, want := range wantProjection {
		if response.Projection[i] != want {
			t.Fatalf("projection %d: got %+v, want %+v", i, response.Projection[i], want)
		}
	}
}

func TestPendingPeriodFilters(t *testing.T) {
	seed := seededPendingStore()
	today := seed.today.String()
	cases := []struct {
		query      string
		wantTotal  int
		wantGroups []string
	}{
		{"?period=30d", 3, []string{"atrasadas", today, seed.today.AddDays(5).String()}},
		{"?period=todas", 3, []string{"atrasadas", today, seed.today.AddDays(5).String()}},
		{"?period=7d", 3, []string{"atrasadas", today, seed.today.AddDays(5).String()}},
		{"?period=atrasadas", 1, []string{"atrasadas"}},
		{"?period=hoje", 1, []string{today}},
	}
	for _, testCase := range cases {
		t.Run(testCase.query, func(t *testing.T) {
			rec := pendingGet(t, seed, testCase.query)
			if rec.Code != http.StatusOK {
				t.Fatalf("got %d, body %s", rec.Code, rec.Body)
			}
			response := decodePending(t, rec)
			if response.Total != testCase.wantTotal || len(response.Groups) != len(testCase.wantGroups) {
				t.Fatalf("total/groups: %d/%d (body %s)", response.Total, len(response.Groups), rec.Body)
			}
			for i, want := range testCase.wantGroups {
				if response.Groups[i].Key != want {
					t.Fatalf("group %d: got %q, want %q", i, response.Groups[i].Key, want)
				}
			}
		})
	}
}

func TestPendingScopeFilters(t *testing.T) {
	seed := seededPendingStore()
	cases := []struct {
		query      string
		total      int
		receiv     string
		payable    string
		balance    string
		projection string
	}{
		{"?projectId=1", 1, "0.00", "300.00", "1000.00", "700.00"},
		{"?projectId=2", 2, "50.00", "200.00", "0.00", "0.00"},
		{"?type=entrada", 1, "50.00", "0.00", "1000.00", "1000.00"},
		{"?categoryId=2", 2, "0.00", "500.00", "0.00", "-300.00"},
		{"?projectId=1&categoryId=2", 1, "0.00", "300.00", "0.00", "-300.00"},
	}
	for _, testCase := range cases {
		t.Run(testCase.query, func(t *testing.T) {
			rec := pendingGet(t, seed, testCase.query)
			if rec.Code != http.StatusOK {
				t.Fatalf("got %d, body %s", rec.Code, rec.Body)
			}
			response := decodePending(t, rec)
			if response.Total != testCase.total {
				t.Fatalf("total: got %d, want %d", response.Total, testCase.total)
			}
			if response.Metrics.Receivable != testCase.receiv ||
				response.Metrics.Payable != testCase.payable ||
				response.Metrics.CurrentBalance != testCase.balance {
				t.Fatalf("metrics: %+v", response.Metrics)
			}
			if response.Projection[0].Balance != testCase.projection {
				t.Fatalf("atrasadas milestone: got %q, want %q", response.Projection[0].Balance, testCase.projection)
			}
		})
	}
}

func TestPendingInvalidParams(t *testing.T) {
	seed := seededPendingStore()
	cases := []struct {
		query    string
		contains string
	}{
		{"?period=30d,7d", "period aceita um valor só."},
		{"?period=mes", "period inválido"},
		{"?projectId=abc", `projectId inválido: "abc".`},
		{"?projectId=0", `projectId inválido: "0".`},
		{"?type=credit", "type inválido"},
		{"?categoryId=x", `categoryId inválido: "x".`},
	}
	for _, testCase := range cases {
		t.Run(testCase.query, func(t *testing.T) {
			rec := pendingGet(t, seed, testCase.query)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("got %d, body %s", rec.Code, rec.Body)
			}
			if message := decodeError(t, rec); !strings.Contains(message, testCase.contains) {
				t.Fatalf("message %q does not contain %q", message, testCase.contains)
			}
		})
	}
}

func TestPendingEmptyResultIsArray(t *testing.T) {
	seed := seededPendingStore()
	rec := pendingGet(t, seed, "?projectId=9")
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
	response := decodePending(t, rec)
	if response.Total != 0 || response.Groups == nil || len(response.Groups) != 0 {
		t.Fatalf("groups must be []: %s", rec.Body)
	}
	if response.Metrics.CurrentBalance != "0.00" || len(response.Projection) != 5 {
		t.Fatalf("empty envelope: %s", rec.Body)
	}
	for _, point := range response.Projection {
		if point.Balance != "0.00" {
			t.Fatalf("zero projection: %+v", point)
		}
	}
}

func TestPendingExportICS(t *testing.T) {
	seed := seededPendingStore()
	router := newTestRouter(seed.store, newFakeProjects())
	rec := do(router, http.MethodPost, "/api/v1/transactions/pending/export.ics", "")

	if rec.Code != http.StatusOK {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
	if contentType := rec.Header().Get("Content-Type"); contentType != "text/calendar; charset=utf-8" {
		t.Fatalf("content type: %q", contentType)
	}
	today := seed.today.String()
	wantDisposition := `attachment; filename="` + today + `-30d-all.ics"`
	if disposition := rec.Header().Get("Content-Disposition"); disposition != wantDisposition {
		t.Fatalf("disposition: got %q, want %q", disposition, wantDisposition)
	}

	body := rec.Body.String()
	if !strings.Contains(body, "BEGIN:VCALENDAR\r\n") || !strings.HasSuffix(body, "END:VCALENDAR\r\n") {
		t.Fatalf("calendar envelope: %q", body)
	}
	compact := strings.ReplaceAll(seed.today.String(), "-", "")
	if !strings.Contains(body, "DTSTAMP:"+compact+"T000000Z") {
		t.Fatalf("dtstamp: %q", body)
	}

	overdueUID := "UID:pendencia-" + formatInt(seed.overdue) + "-" + strings.ReplaceAll(seed.today.AddDays(-3).String(), "-", "") + "@mdca"
	futureUID := "UID:pendencia-" + formatInt(seed.future) + "-" + strings.ReplaceAll(seed.today.AddDays(5).String(), "-", "") + "@mdca"
	if !strings.Contains(body, overdueUID) || !strings.Contains(body, futureUID) {
		t.Fatalf("events missing: %q", body)
	}
	if strings.Index(body, overdueUID) > strings.Index(body, futureUID) {
		t.Fatalf("events must follow the group order (overdue first): %q", body)
	}
	if strings.Contains(body, "UID:pendencia-"+formatInt(seed.cancel)) {
		t.Fatalf("cancelled rows must not be exported: %q", body)
	}
	// A vírgula do valor é escapada pelo RFC 5545.
	if !strings.Contains(body, `SUMMARY:A pagar: Conta de luz (R$ 300\,00)`) {
		t.Fatalf("summary: %q", body)
	}
	if !strings.Contains(body, `SUMMARY:A receber: Rifa (R$ 50\,00)`) {
		t.Fatalf("summary: %q", body)
	}
}

func TestPendingExportICSFiltersAndFileName(t *testing.T) {
	seed := seededPendingStore()
	router := newTestRouter(seed.store, newFakeProjects())
	today := seed.today.String()

	cases := []struct {
		query    string
		wantName string
		wantUIDs []int64
		skipUIDs []int64
	}{
		{"?period=todas&projectId=1", today + "-todas-reforco-escolar.ics", []int64{seed.overdue}, []int64{seed.dueToday, seed.future}},
		{"?period=hoje", today + "-hoje-all.ics", []int64{seed.dueToday}, []int64{seed.overdue, seed.future}},
		{"?period=7d&projectId=2,1", today + "-7d-futsal-comunitario-reforco-escolar.ics", []int64{seed.overdue, seed.dueToday, seed.future}, nil},
		{"?projectId=9", today + "-30d-projeto-9.ics", nil, []int64{seed.overdue, seed.dueToday, seed.future}},
	}
	for _, testCase := range cases {
		t.Run(testCase.query, func(t *testing.T) {
			rec := do(router, http.MethodPost, "/api/v1/transactions/pending/export.ics"+testCase.query, "")
			if rec.Code != http.StatusOK {
				t.Fatalf("got %d, body %s", rec.Code, rec.Body)
			}
			wantDisposition := `attachment; filename="` + testCase.wantName + `"`
			if disposition := rec.Header().Get("Content-Disposition"); disposition != wantDisposition {
				t.Fatalf("disposition: got %q, want %q", disposition, wantDisposition)
			}
			body := rec.Body.String()
			for _, id := range testCase.wantUIDs {
				if !strings.Contains(body, "UID:pendencia-"+formatInt(id)+"-") {
					t.Errorf("missing event %d: %q", id, body)
				}
			}
			for _, id := range testCase.skipUIDs {
				if strings.Contains(body, "UID:pendencia-"+formatInt(id)+"-") {
					t.Errorf("event %d must be filtered out: %q", id, body)
				}
			}
		})
	}
}

func TestPendingExportICSRejectsGet(t *testing.T) {
	seed := seededPendingStore()
	router := newTestRouter(seed.store, newFakeProjects())
	rec := do(router, http.MethodGet, "/api/v1/transactions/pending/export.ics", "")
	if rec.Code == http.StatusOK {
		t.Fatalf("GET must not export: got %d", rec.Code)
	}
}

func TestPendingExportICSRejectsBadParams(t *testing.T) {
	seed := seededPendingStore()
	router := newTestRouter(seed.store, newFakeProjects())
	rec := do(router, http.MethodPost, "/api/v1/transactions/pending/export.ics?period=30d,7d", "")
	if rec.Code != http.StatusBadRequest || !strings.Contains(decodeError(t, rec), "period aceita um valor só.") {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
	if contentType := rec.Header().Get("Content-Type"); strings.Contains(contentType, "text/calendar") {
		t.Fatalf("error must stay JSON: %q", contentType)
	}
}

func formatInt(value int64) string {
	return strconv.FormatInt(value, 10)
}
