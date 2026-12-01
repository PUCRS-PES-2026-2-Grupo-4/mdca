package transaction

import (
	"bytes"
	"context"
	"encoding/csv"
	"errors"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/xuri/excelize/v2"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

const exportPath = "/api/v1/transactions/export"

// exportStore wraps the fake store to count the calls the export makes and to
// fail the attachments lookup on demand.
type exportStore struct {
	*fakeStore
	listCalls        int
	attachmentCalls  int
	attachmentsError error
}

func (s *exportStore) List(ctx context.Context, f Filter) ([]DetailRow, error) {
	s.listCalls++
	return s.fakeStore.List(ctx, f)
}

func (s *exportStore) Attachments(ctx context.Context, ids []int64) (map[int64][]finance.AttachmentDTO, error) {
	s.attachmentCalls++
	if s.attachmentsError != nil {
		return nil, s.attachmentsError
	}
	return s.fakeStore.Attachments(ctx, ids)
}

// seededExportStore holds five rows. Four are in August 2026:
//
//	1  2026-08-05 entrada   pago      1500.50 cat 1 proj 1 (Reforço Escolar), partner, monthly
//	2  2026-08-10 saida     pendente   300.00 cat 2 proj 2 (Futsal Comunitário), formula-like description
//	3  2026-08-20 planejado pendente   200.00 cat 2 proj 3 (no name: "Projeto 3")
//	4  2026-08-15 saida     cancelado  999.00 cat 1 proj 1
//
// and one in September:
//
//	5  2026-09-02 entrada   pago        50.00 cat 1 proj 2
func seededExportStore() *exportStore {
	store := newFakeStore()
	store.partnerNames[1] = "Parceiro A"
	store.seed(Transaction{
		AccountID: 1, Status: finance.StatusPago, Amount: "1500.50",
		Date: date.MustParse("2026-08-05"), Type: finance.TypeEntrada,
		CategoryID: 1, ProjectID: 1, Description: "Doação",
		PartnerID: int64Ptr(1), RecurrenceFrequency: strPtr(finance.FrequencyMensal),
	})
	store.seed(Transaction{
		AccountID: 2, Status: finance.StatusPendente, Amount: "300.00",
		Date: date.MustParse("2026-08-10"), Type: finance.TypeSaida,
		CategoryID: 2, ProjectID: 2, Description: "=Conta de luz",
	})
	store.seed(Transaction{
		AccountID: 3, Status: finance.StatusPendente, Amount: "200.00",
		Date: date.MustParse("2026-08-20"), Type: finance.TypePlanejado,
		CategoryID: 2, ProjectID: 3, Description: "Oficina",
	})
	store.seed(Transaction{
		AccountID: 1, Status: finance.StatusCancelado, Amount: "999.00",
		Date: date.MustParse("2026-08-15"), Type: finance.TypeSaida,
		CategoryID: 1, ProjectID: 1, Description: "Cancelado",
		CancelReason: strPtr("duplicidade"),
	})
	store.seed(Transaction{
		AccountID: 2, Status: finance.StatusPago, Amount: "50.00",
		Date: date.MustParse("2026-09-02"), Type: finance.TypeEntrada,
		CategoryID: 1, ProjectID: 2, Description: "Rifa",
	})
	store.attachments[1] = []finance.AttachmentDTO{{ID: 1, Name: "a.pdf"}, {ID: 2, Name: "b.pdf"}}
	store.attachments[2] = []finance.AttachmentDTO{{ID: 3, Name: "c.pdf"}}
	return &exportStore{fakeStore: store}
}

// fixClock pins the export clock for the duration of the test.
func fixClock(t *testing.T, at time.Time) {
	t.Helper()
	previous := now
	now = func() time.Time { return at }
	t.Cleanup(func() { now = previous })
}

func postExport(t *testing.T, store Store, projects ProjectResolver, body string) *httptest.ResponseRecorder {
	t.Helper()
	return do(newTestRouter(store, projects), http.MethodPost, exportPath, body)
}

// csvTables strips the BOM and splits the body into its tables (separated by
// a blank line), each parsed as CSV records.
func csvTables(t *testing.T, body string) [][][]string {
	t.Helper()
	if !strings.HasPrefix(body, "\xEF\xBB\xBF") {
		t.Fatalf("CSV body must start with the UTF-8 BOM: %q", body)
	}
	body = strings.TrimPrefix(body, "\xEF\xBB\xBF")
	var tables [][][]string
	for _, chunk := range strings.Split(body, "\n\n") {
		reader := csv.NewReader(strings.NewReader(chunk))
		reader.Comma = ';'
		reader.FieldsPerRecord = -1
		records, err := reader.ReadAll()
		if err != nil {
			t.Fatalf("parse CSV %q: %v", chunk, err)
		}
		tables = append(tables, records)
	}
	return tables
}

func assertTable(t *testing.T, name string, got, want [][]string) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%s mismatch:\n got %q\nwant %q", name, got, want)
	}
}

func mustOK(t *testing.T, rec *httptest.ResponseRecorder) {
	t.Helper()
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
}

func TestExportFiltersReachStore(t *testing.T) {
	store := seededExportStore()
	body := `{"format":"csv","from":"2026-08-01","to":"2026-08-31","projectIds":[1,2],"categoryIds":[1,2],` +
		`"types":["entrada","saida"],"statuses":["pago","pendente"],"columns":["description"],"includeTotals":false}`
	rec := postExport(t, store, newFakeProjects(), body)
	mustOK(t, rec)

	f := store.lastFilter
	if f.From == nil || f.From.String() != "2026-08-01" {
		t.Errorf("From = %v, want 2026-08-01", f.From)
	}
	if f.To == nil || f.To.String() != "2026-08-31" {
		t.Errorf("To = %v, want 2026-08-31", f.To)
	}
	if !reflect.DeepEqual(f.ProjectIDs, []int64{1, 2}) {
		t.Errorf("ProjectIDs = %v", f.ProjectIDs)
	}
	if !reflect.DeepEqual(f.CategoryIDs, []int64{1, 2}) {
		t.Errorf("CategoryIDs = %v", f.CategoryIDs)
	}
	if !reflect.DeepEqual(f.Types, []string{"entrada", "saida"}) {
		t.Errorf("Types = %v", f.Types)
	}
	if !reflect.DeepEqual(f.Statuses, []string{"pago", "pendente"}) {
		t.Errorf("Statuses = %v", f.Statuses)
	}
	if len(f.AccountIDs) != 0 || len(f.BudgetIDs) != 0 {
		t.Errorf("unexpected account/budget filters: %+v", f)
	}

	// Rows 2 (08-10) and 1 (08-05) match; 3 is planejado, 4 cancelado, 5 in September.
	tables := csvTables(t, rec.Body.String())
	assertTable(t, "rows", tables[0], [][]string{{"Descrição"}, {"'=Conta de luz"}, {"Doação"}})
	if len(tables) != 1 {
		t.Fatalf("no totals expected, got %d tables", len(tables))
	}
}

func TestExportWithoutFiltersHasEmptyFilter(t *testing.T) {
	store := seededExportStore()
	rec := postExport(t, store, newFakeProjects(), `{"format":"csv"}`)
	mustOK(t, rec)
	// Only the row cap is set: maxExportRows+1 detects an oversized export.
	if !reflect.DeepEqual(store.lastFilter, Filter{Limit: maxExportRows + 1}) {
		t.Fatalf("filter = %+v, want only the row cap", store.lastFilter)
	}
	if rows := csvTables(t, rec.Body.String())[0]; len(rows) != 6 {
		t.Fatalf("want header + 5 rows, got %q", rows)
	}
}

func TestExportSameDayRangeIsAllowed(t *testing.T) {
	store := seededExportStore()
	rec := postExport(t, store, newFakeProjects(), `{"format":"csv","from":"2026-08-10","to":"2026-08-10","columns":["description"]}`)
	mustOK(t, rec)
	assertTable(t, "rows", csvTables(t, rec.Body.String())[0], [][]string{{"Descrição"}, {"'=Conta de luz"}})
}

func TestExportHeadersCSV(t *testing.T) {
	fixClock(t, time.Date(2026, time.November, 4, 13, 5, 9, 0, time.UTC))
	rec := postExport(t, seededExportStore(), newFakeProjects(), `{"format":"csv"}`)
	mustOK(t, rec)
	if got := rec.Header().Get("Content-Type"); got != "text/csv; charset=utf-8" {
		t.Errorf("Content-Type = %q", got)
	}
	want := `attachment; filename="relatorio-2026-11-04-13-05-09.csv"`
	if got := rec.Header().Get("Content-Disposition"); got != want {
		t.Errorf("Content-Disposition = %q, want %q", got, want)
	}
}

func TestExportHeadersXLSX(t *testing.T) {
	fixClock(t, time.Date(2026, time.January, 2, 3, 4, 5, 0, time.UTC))
	rec := postExport(t, seededExportStore(), newFakeProjects(), `{"format":"xlsx"}`)
	mustOK(t, rec)
	if got := rec.Header().Get("Content-Type"); got != "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" {
		t.Errorf("Content-Type = %q", got)
	}
	want := `attachment; filename="relatorio-2026-01-02-03-04-05.xlsx"`
	if got := rec.Header().Get("Content-Disposition"); got != want {
		t.Errorf("Content-Disposition = %q, want %q", got, want)
	}
}

func TestExportDefaultColumns(t *testing.T) {
	body := `{"format":"csv","from":"2026-08-01","to":"2026-08-31","includeTotals":false}`
	rec := postExport(t, seededExportStore(), newFakeProjects(), body)
	mustOK(t, rec)
	tables := csvTables(t, rec.Body.String())
	if len(tables) != 1 {
		t.Fatalf("want a single table without totals, got %d", len(tables))
	}
	assertTable(t, "default columns", tables[0], [][]string{
		{"Data", "Descrição", "Tipo", "Valor", "Categoria", "Projeto", "Status"},
		{"20/08/2026", "Oficina", "Planejado", "-200,00", "Categoria 2", "Projeto 3", "Pendente"},
		{"15/08/2026", "Cancelado", "Saída", "-999,00", "Categoria 1", "Reforço Escolar", "Cancelado"},
		{"10/08/2026", "'=Conta de luz", "Saída", "-300,00", "Categoria 2", "Futsal Comunitário", "Pendente"},
		{"05/08/2026", "Doação", "Entrada", "1500,50", "Categoria 1", "Reforço Escolar", "Pago"},
	})
}

func TestExportNullColumnsMeansDefault(t *testing.T) {
	rec := postExport(t, seededExportStore(), newFakeProjects(), `{"format":"csv","columns":null}`)
	mustOK(t, rec)
	header := csvTables(t, rec.Body.String())[0][0]
	if !reflect.DeepEqual(header, []string{"Data", "Descrição", "Tipo", "Valor", "Categoria", "Projeto", "Status"}) {
		t.Fatalf("header = %q", header)
	}
}

func TestExportColumnsInRequestedOrder(t *testing.T) {
	body := `{"format":"csv","from":"2026-08-01","to":"2026-08-10",` +
		`"columns":["amount","recurrence","date","partner","account","attachments","type","status","category","project","description"]}`
	rec := postExport(t, seededExportStore(), newFakeProjects(), body)
	mustOK(t, rec)
	assertTable(t, "custom columns", csvTables(t, rec.Body.String())[0], [][]string{
		{"Valor", "Recorrência", "Data", "Parceiro", "Conta", "Anexos", "Tipo", "Status", "Categoria", "Projeto", "Descrição"},
		{"-300,00", "Não", "10/08/2026", "", "Conta 2", "1", "Saída", "Pendente", "Categoria 2", "Futsal Comunitário", "'=Conta de luz"},
		{"1500,50", "Mensal", "05/08/2026", "Parceiro A", "Conta 1", "2", "Entrada", "Pago", "Categoria 1", "Reforço Escolar", "Doação"},
	})
}

func TestExportAttachmentsColumn(t *testing.T) {
	store := seededExportStore()
	rec := postExport(t, store, newFakeProjects(), `{"format":"csv","columns":["description","attachments"]}`)
	mustOK(t, rec)
	assertTable(t, "attachments", csvTables(t, rec.Body.String())[0], [][]string{
		{"Descrição", "Anexos"},
		{"Rifa", "0"},
		{"Oficina", "0"},
		{"Cancelado", "0"},
		{"'=Conta de luz", "1"},
		{"Doação", "2"},
	})
	if store.attachmentCalls != 1 {
		t.Errorf("Attachments called %d times, want 1", store.attachmentCalls)
	}
}

func TestExportSkipsAttachmentsLookupWithoutColumn(t *testing.T) {
	store := seededExportStore()
	store.attachmentsError = errors.New("não deveria ser chamado")
	rec := postExport(t, store, newFakeProjects(), `{"format":"csv"}`)
	mustOK(t, rec)
	if store.attachmentCalls != 0 {
		t.Fatalf("Attachments called %d times, want 0", store.attachmentCalls)
	}
}

func TestExportProjectFallbackOnOutage(t *testing.T) {
	projects := newFakeProjects()
	projects.outage = errors.New("management-service fora")
	body := `{"format":"csv","from":"2026-08-01","to":"2026-08-10","columns":["description","project"]}`
	rec := postExport(t, seededExportStore(), projects, body)
	mustOK(t, rec)
	assertTable(t, "project fallback", csvTables(t, rec.Body.String())[0], [][]string{
		{"Descrição", "Projeto"},
		{"'=Conta de luz", "Projeto 2"},
		{"Doação", "Projeto 1"},
	})
}

var (
	wantCategoryTotals = [][]string{
		{"Categoria", "Entradas", "Saídas", "A receber", "A pagar", "Saldo"},
		{"Categoria 1", "1500,50", "0,00", "0,00", "0,00", "1500,50"},
		{"Categoria 2", "0,00", "0,00", "0,00", "500,00", "0,00"},
		{"Total geral", "1500,50", "0,00", "0,00", "500,00", "1500,50"},
	}
	wantProjectTotals = [][]string{
		{"Projeto", "Entradas", "Saídas", "A receber", "A pagar", "Saldo"},
		{"Futsal Comunitário", "0,00", "0,00", "0,00", "300,00", "0,00"},
		{"Projeto 3", "0,00", "0,00", "0,00", "200,00", "0,00"},
		{"Reforço Escolar", "1500,50", "0,00", "0,00", "0,00", "1500,50"},
		{"Total geral", "1500,50", "0,00", "0,00", "500,00", "1500,50"},
	}
)

func TestExportIncludeTotalsCSV(t *testing.T) {
	// No "project" column: the names must still be resolved for the totals.
	body := `{"format":"csv","from":"2026-08-01","to":"2026-08-31","columns":["description"],"includeTotals":true}`
	rec := postExport(t, seededExportStore(), newFakeProjects(), body)
	mustOK(t, rec)
	tables := csvTables(t, rec.Body.String())
	if len(tables) != 3 {
		t.Fatalf("want 3 tables (rows, categories, projects), got %d: %q", len(tables), tables)
	}
	assertTable(t, "rows", tables[0], [][]string{
		{"Descrição"}, {"Oficina"}, {"Cancelado"}, {"'=Conta de luz"}, {"Doação"},
	})
	// The cancelled 999.00 saída (category 1, project 1) is left out of both.
	assertTable(t, "category totals", tables[1], wantCategoryTotals)
	assertTable(t, "project totals", tables[2], wantProjectTotals)
}

func TestExportIncludeTotalsProjectFallback(t *testing.T) {
	projects := newFakeProjects()
	projects.outage = errors.New("management-service fora")
	body := `{"format":"csv","from":"2026-08-01","to":"2026-08-31","columns":["description"],"includeTotals":true}`
	rec := postExport(t, seededExportStore(), projects, body)
	mustOK(t, rec)
	tables := csvTables(t, rec.Body.String())
	assertTable(t, "project totals", tables[2], [][]string{
		{"Projeto", "Entradas", "Saídas", "A receber", "A pagar", "Saldo"},
		{"Projeto 1", "1500,50", "0,00", "0,00", "0,00", "1500,50"},
		{"Projeto 2", "0,00", "0,00", "0,00", "300,00", "0,00"},
		{"Projeto 3", "0,00", "0,00", "0,00", "200,00", "0,00"},
		{"Total geral", "1500,50", "0,00", "0,00", "500,00", "1500,50"},
	})
}

func TestExportEmptyResult(t *testing.T) {
	body := `{"format":"csv","from":"2030-01-01","columns":["date","amount"],"includeTotals":true}`
	rec := postExport(t, seededExportStore(), newFakeProjects(), body)
	mustOK(t, rec)
	tables := csvTables(t, rec.Body.String())
	if len(tables) != 3 {
		t.Fatalf("want 3 tables, got %q", tables)
	}
	assertTable(t, "rows", tables[0], [][]string{{"Data", "Valor"}})
	zeros := []string{"Total geral", "0,00", "0,00", "0,00", "0,00", "0,00"}
	assertTable(t, "category totals", tables[1], [][]string{wantCategoryTotals[0], zeros})
	assertTable(t, "project totals", tables[2], [][]string{wantProjectTotals[0], zeros})
}

func TestExportXLSX(t *testing.T) {
	body := `{"format":"xlsx","from":"2026-08-01","to":"2026-08-31","columns":["date","description","amount","attachments"],"includeTotals":true}`
	rec := postExport(t, seededExportStore(), newFakeProjects(), body)
	mustOK(t, rec)

	file, err := excelize.OpenReader(bytes.NewReader(rec.Body.Bytes()))
	if err != nil {
		t.Fatalf("response is not a valid xlsx: %v", err)
	}
	defer file.Close()

	const sheet = "Relatório"
	if sheets := file.GetSheetList(); !reflect.DeepEqual(sheets, []string{sheet}) {
		t.Fatalf("sheets = %v", sheets)
	}
	rows, err := file.GetRows(sheet)
	if err != nil {
		t.Fatal(err)
	}
	// header + 4 rows, blank, header + 3 categories rows, blank, header + 4 project rows
	if len(rows) != 5+1+4+1+5 {
		t.Fatalf("got %d rows: %q", len(rows), rows)
	}
	if !reflect.DeepEqual(rows[0], []string{"Data", "Descrição", "Valor", "Anexos"}) {
		t.Errorf("header = %q", rows[0])
	}
	if !reflect.DeepEqual(rows[4], []string{"05/08/2026", "Doação", "1,500.50", "2"}) {
		t.Errorf("last data row = %q", rows[4])
	}
	if got := rows[3][1]; got != "=Conta de luz" {
		t.Errorf("xlsx keeps the text as-is (no apostrophe), got %q", got)
	}
	if formula, _ := file.GetCellFormula(sheet, "B4"); formula != "" {
		t.Errorf("B4 must not be a formula, got %q", formula)
	}

	raw := excelize.Options{RawCellValue: true}
	if got, _ := file.GetCellValue(sheet, "C5", raw); got != "1500.5" {
		t.Errorf("amount C5 raw = %q, want numeric 1500.5", got)
	}
	if got, _ := file.GetCellValue(sheet, "C4", raw); got != "-300" {
		t.Errorf("saída amount C4 raw = %q, want signed numeric -300", got)
	}
	if got, _ := file.GetCellValue(sheet, "A5", raw); got != "46239" {
		t.Errorf("date A5 raw = %q, want Excel serial 46239 (2026-08-05)", got)
	}

	if len(rows[5]) != 0 {
		t.Errorf("row 6 should be blank, got %q", rows[5])
	}
	if !reflect.DeepEqual(rows[6], wantCategoryTotals[0]) {
		t.Errorf("category totals header = %q", rows[6])
	}
	if rows[8][0] != "Categoria 2" {
		t.Errorf("row 9 = %q", rows[8])
	}
	if got, _ := file.GetCellValue(sheet, "E9", raw); got != "500" {
		t.Errorf("category 2 payables E9 raw = %q, want 500", got)
	}
	if got, _ := file.GetCellValue(sheet, "F9", raw); got != "0" {
		t.Errorf("category 2 balance F9 raw = %q, want 0", got)
	}
	if len(rows[10]) != 0 {
		t.Errorf("row 11 should be blank, got %q", rows[10])
	}
	if !reflect.DeepEqual(rows[11], wantProjectTotals[0]) {
		t.Errorf("project totals header = %q", rows[11])
	}
	if !reflect.DeepEqual(rows[15][:1], []string{"Total geral"}) {
		t.Errorf("last row = %q", rows[15])
	}
	if got, _ := file.GetCellValue(sheet, "F16", raw); got != "1500.5" {
		t.Errorf("overall balance F16 raw = %q, want 1500.5", got)
	}
}

func TestExportIncludeTotalsDefaultsToTrue(t *testing.T) {
	body := `{"format":"csv","from":"2026-08-01","to":"2026-08-31","columns":["description"]}`
	rec := postExport(t, seededExportStore(), newFakeProjects(), body)
	mustOK(t, rec)
	if tables := csvTables(t, rec.Body.String()); len(tables) != 3 {
		t.Fatalf("want rows + 2 totals tables by default, got %d", len(tables))
	}
}

func TestExportTotalsGroupByIDAndSortInPortuguese(t *testing.T) {
	store := newFakeStore()
	for _, tx := range []Transaction{
		{ProjectID: 1, CategoryID: 1, Amount: "10.00"},
		{ProjectID: 2, CategoryID: 2, Amount: "20.00"}, // same name as project 1
		{ProjectID: 3, CategoryID: 3, Amount: "30.00"},
		{ProjectID: 4, CategoryID: 4, Amount: "40.00"},
	} {
		tx.AccountID, tx.Status, tx.Type, tx.Description = 1, finance.StatusPago, finance.TypeEntrada, "x"
		tx.Date = date.MustParse("2026-08-01")
		store.seed(tx)
	}
	projects := newFakeProjects()
	projects.names = map[int64]string{1: "Horta", 2: "Horta", 3: "Água Limpa", 4: "esporte"}
	rec := postExport(t, &exportStore{fakeStore: store}, projects, `{"format":"csv","columns":["amount"]}`)
	mustOK(t, rec)
	assertTable(t, "project totals", csvTables(t, rec.Body.String())[2], [][]string{
		{"Projeto", "Entradas", "Saídas", "A receber", "A pagar", "Saldo"},
		{"Água Limpa", "30,00", "0,00", "0,00", "0,00", "30,00"},
		{"esporte", "40,00", "0,00", "0,00", "0,00", "40,00"},
		{"Horta", "10,00", "0,00", "0,00", "0,00", "10,00"},
		{"Horta", "20,00", "0,00", "0,00", "0,00", "20,00"},
		{"Total geral", "100,00", "0,00", "0,00", "0,00", "100,00"},
	})
}

// Regressão do relatório de nov/2026 a jan/2027 (Pago + Pendente): o
// aluguel de 2000.00 pago em dezembro e o de janeiro ainda pendente davam
// "Saídas 4000.00" e o Saldo misturava pago e pendente.
func TestExportTotalsSeparatePaidFromPending(t *testing.T) {
	store := newFakeStore()
	for _, tx := range []Transaction{
		{Date: date.MustParse("2026-11-05"), Type: finance.TypeEntrada, Status: finance.StatusPago, Amount: "800.00", CategoryID: 2, Description: "Doação"},
		{Date: date.MustParse("2026-12-10"), Type: finance.TypeSaida, Status: finance.StatusPago, Amount: "2000.00", CategoryID: 1, Description: "Aluguel"},
		{Date: date.MustParse("2027-01-05"), Type: finance.TypeEntrada, Status: finance.StatusPendente, Amount: "500.00", CategoryID: 2, Description: "Rifa"},
		{Date: date.MustParse("2027-01-10"), Type: finance.TypeSaida, Status: finance.StatusPendente, Amount: "2000.00", CategoryID: 1, Description: "Aluguel"},
		{Date: date.MustParse("2027-01-20"), Type: finance.TypePlanejado, Status: finance.StatusPendente, Amount: "1300.00", CategoryID: 3, Description: "Oficina"},
	} {
		tx.AccountID, tx.ProjectID = 1, 1
		store.seed(tx)
	}
	body := `{"format":"csv","from":"2026-11-01","to":"2027-01-31","statuses":["pago","pendente"],` +
		`"columns":["description","type","amount","status"],"includeTotals":true}`
	rec := postExport(t, &exportStore{fakeStore: store}, newFakeProjects(), body)
	mustOK(t, rec)

	// Separador ";" e vírgula decimal; saída e planejado com sinal negativo.
	if !strings.Contains(rec.Body.String(), "Oficina;Planejado;-1300,00;Pendente\n") {
		t.Fatalf("CSV must use ';' and decimal comma with signed amounts:\n%s", rec.Body)
	}
	tables := csvTables(t, rec.Body.String())
	assertTable(t, "rows", tables[0], [][]string{
		{"Descrição", "Tipo", "Valor", "Status"},
		{"Oficina", "Planejado", "-1300,00", "Pendente"},
		{"Aluguel", "Saída", "-2000,00", "Pendente"},
		{"Rifa", "Entrada", "500,00", "Pendente"},
		{"Aluguel", "Saída", "-2000,00", "Pago"},
		{"Doação", "Entrada", "800,00", "Pago"},
	})
	assertTable(t, "category totals", tables[1], [][]string{
		{"Categoria", "Entradas", "Saídas", "A receber", "A pagar", "Saldo"},
		{"Categoria 1", "0,00", "2000,00", "0,00", "2000,00", "-2000,00"},
		{"Categoria 2", "800,00", "0,00", "500,00", "0,00", "800,00"},
		{"Categoria 3", "0,00", "0,00", "0,00", "1300,00", "0,00"},
		{"Total geral", "800,00", "2000,00", "500,00", "3300,00", "-1200,00"},
	})
}

func TestExportTooManyRowsIs422(t *testing.T) {
	previous := maxExportRows
	maxExportRows = 3
	t.Cleanup(func() { maxExportRows = previous })

	store := seededExportStore()
	rec := postExport(t, store, newFakeProjects(), `{"format":"xlsx"}`)
	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
	if got, want := decodeError(t, rec), "O relatório passa de 3 lançamentos. Refine os filtros."; got != want {
		t.Fatalf("error = %q, want %q", got, want)
	}
	if store.lastFilter.Limit != 4 {
		t.Fatalf("Limit = %d, want 4", store.lastFilter.Limit)
	}
	if rec.Header().Get("Content-Disposition") != "" {
		t.Fatal("no file expected")
	}

	maxExportRows = 5 // exactly at the cap is fine
	mustOK(t, postExport(t, seededExportStore(), newFakeProjects(), `{"format":"csv"}`))
}

func TestExportValidation(t *testing.T) {
	cases := []struct {
		name, body, want string
	}{
		{"malformed JSON", `{"format":`, msgBodyInvalid},
		{"empty body", ``, msgBodyInvalid},
		{"trailing data", `{"format":"csv"} lixo`, msgBodyInvalid},
		{"two objects", `{"format":"csv"}{"format":"xlsx"}`, msgBodyInvalid},
		{"not an object", `[]`, msgBodyInvalid},
		{"format wrong type", `{"format":1}`, msgBodyInvalid},
		{"ids wrong type", `{"format":"csv","projectIds":["1"]}`, msgBodyInvalid},
		{"format pdf", `{"format":"pdf"}`, `format inválido: "pdf". Use csv, xlsx.`},
		{"format uppercase", `{"format":"CSV"}`, `format inválido: "CSV". Use csv, xlsx.`},
		{"missing format", `{}`, `format inválido: "". Use csv, xlsx.`},
		{"bad from layout", `{"format":"csv","from":"01/08/2026"}`, `from inválido: "01/08/2026". Use yyyy-mm-dd.`},
		{"impossible from", `{"format":"csv","from":"2026-02-30"}`, `from inválido: "2026-02-30". Use yyyy-mm-dd.`},
		{"bad to", `{"format":"csv","to":"2026-8-1"}`, `to inválido: "2026-8-1". Use yyyy-mm-dd.`},
		{"from after to", `{"format":"csv","from":"2026-09-01","to":"2026-08-31"}`, "from não pode ser posterior a to."},
		{"invalid type", `{"format":"csv","types":["entrada","transferencia"]}`, `types inválido: "transferencia". Use entrada, saida, planejado.`},
		{"invalid status", `{"format":"csv","statuses":["aberto"]}`, `statuses inválido: "aberto". Use pago, pendente, cancelado.`},
		{"zero project id", `{"format":"csv","projectIds":[1,0]}`, "projectIds inválido: 0."},
		{"negative category id", `{"format":"csv","categoryIds":[-3]}`, "categoryIds inválido: -3."},
		{"unknown column", `{"format":"csv","columns":["date","valor"]}`,
			`columns inválido: "valor". Use date, description, type, amount, category, project, account, partner, status, attachments, recurrence.`},
		{"duplicate column", `{"format":"csv","columns":["date","amount","date"]}`, `columns: "date" repetida.`},
		{"empty columns", `{"format":"xlsx","columns":[]}`, "columns: selecione pelo menos uma coluna."},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := seededExportStore()
			rec := postExport(t, store, newFakeProjects(), tc.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("got %d, body %s", rec.Code, rec.Body)
			}
			if got := decodeError(t, rec); got != tc.want {
				t.Errorf("error = %q, want %q", got, tc.want)
			}
			if got := rec.Header().Get("Content-Disposition"); got != "" {
				t.Errorf("no file on error, got Content-Disposition %q", got)
			}
			if store.listCalls != 0 {
				t.Errorf("store.List called on invalid input")
			}
		})
	}
}

func TestExportStoreErrorIs500(t *testing.T) {
	store := seededExportStore()
	store.failWith = errors.New("banco indisponível")
	rec := postExport(t, store, newFakeProjects(), `{"format":"csv"}`)
	if rec.Code != http.StatusInternalServerError || decodeError(t, rec) != "erro interno do servidor" {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
	if got := rec.Header().Get("Content-Disposition"); got != "" {
		t.Errorf("no file on error, got Content-Disposition %q", got)
	}
}

func TestExportAttachmentsErrorIs500(t *testing.T) {
	store := seededExportStore()
	store.attachmentsError = errors.New("banco indisponível")
	rec := postExport(t, store, newFakeProjects(), `{"format":"xlsx","columns":["attachments"]}`)
	if rec.Code != http.StatusInternalServerError || decodeError(t, rec) != "erro interno do servidor" {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
	if got := rec.Header().Get("Content-Disposition"); got != "" {
		t.Errorf("no file on error, got Content-Disposition %q", got)
	}
}

func TestExportGetIsNotAnExport(t *testing.T) {
	// GET /transactions/export falls through to GET /transactions/:id, which
	// rejects "export" as an id: no file, no listing.
	store := seededExportStore()
	rec := do(newTestRouter(store, newFakeProjects()), http.MethodGet, exportPath, "")
	if rec.Code != http.StatusBadRequest || decodeError(t, rec) != "id inválido" {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
	if got := rec.Header().Get("Content-Disposition"); got != "" {
		t.Errorf("GET must not serve a file, got Content-Disposition %q", got)
	}
	if strings.HasPrefix(rec.Header().Get("Content-Type"), "text/csv") {
		t.Errorf("GET must not serve CSV, got %q", rec.Header().Get("Content-Type"))
	}
	if store.listCalls != 0 {
		t.Errorf("GET must not list transactions")
	}
}
