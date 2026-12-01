package report

import (
	"bytes"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/xuri/excelize/v2"
)

func sampleTables() []Table {
	return []Table{
		{
			Headers: []string{"Data", "Descrição", "Valor", "Anexos"},
			Rows: [][]any{
				{Date(time.Date(2026, time.August, 5, 0, 0, 0, 0, time.Local)), "Aluguel", Money(150050), 2},
				{Date(time.Date(2026, time.December, 31, 0, 0, 0, 0, time.Local)), "Estorno", Money(-1999), 0},
			},
		},
		{
			Headers: []string{"Categoria", "Saldo"},
			Rows: [][]any{
				{"Doações", Money(100000)},
				{"Total", Money(-5)},
			},
		},
	}
}

func writeString(t *testing.T, format string, tables []Table) string {
	t.Helper()
	var buf bytes.Buffer
	if err := Write(&buf, format, tables); err != nil {
		t.Fatalf("Write(%s): %v", format, err)
	}
	return buf.String()
}

func TestWriteCSV(t *testing.T) {
	out := writeString(t, FormatCSV, sampleTables())

	if !strings.HasPrefix(out, "\xEF\xBB\xBF") {
		t.Fatalf("CSV must start with the UTF-8 BOM: %q", out)
	}
	want := "\xEF\xBB\xBF" +
		"Data;Descrição;Valor;Anexos\n" +
		"05/08/2026;Aluguel;1500,50;2\n" +
		"31/12/2026;Estorno;-19,99;0\n" +
		"\n" +
		"Categoria;Saldo\n" +
		"Doações;1000,00\n" +
		"Total;-0,05\n"
	if out != want {
		t.Fatalf("CSV mismatch:\n got %q\nwant %q", out, want)
	}
}

func TestWriteCSVSingleTableHasNoBlankLine(t *testing.T) {
	out := writeString(t, FormatCSV, []Table{{Headers: []string{"A"}, Rows: [][]any{{"x"}}}})
	if out != "\xEF\xBB\xBFA\nx\n" {
		t.Fatalf("got %q", out)
	}
}

func TestWriteCSVHeaderOnlyTable(t *testing.T) {
	out := writeString(t, FormatCSV, []Table{{Headers: []string{"Data", "Valor"}}})
	if out != "\xEF\xBB\xBFData;Valor\n" {
		t.Fatalf("got %q", out)
	}
}

func TestWriteCSVNeutralizesFormulas(t *testing.T) {
	tables := []Table{{
		Headers: []string{"Descrição"},
		Rows: [][]any{
			{"=SUM(A1:A9)"},
			{"+5511999"},
			{"-2+3"},
			{"@cmd"},
			{"\tTab"},
			{"\rCR"},
			{"normal = text"},
			{struct{ X string }{"=x"}}, // default branch uses %v
		},
	}}
	out := writeString(t, FormatCSV, tables)
	want := "\xEF\xBB\xBF" +
		"Descrição\n" +
		"'=SUM(A1:A9)\n" +
		"'+5511999\n" +
		"'-2+3\n" +
		"'@cmd\n" +
		"'\tTab\n" +
		"\"'\rCR\"\n" +
		"normal = text\n" +
		"{=x}\n"
	if out != want {
		t.Fatalf("CSV mismatch:\n got %q\nwant %q", out, want)
	}
}

func TestWriteCSVEmptyCells(t *testing.T) {
	tables := []Table{{
		Headers: []string{"Descrição", "Parceiro", "Valor"},
		Rows:    [][]any{{"Rifa", "", Money(0)}, {nil, nil, Money(5)}},
	}}
	out := writeString(t, FormatCSV, tables)
	want := "\xEF\xBB\xBFDescrição;Parceiro;Valor\nRifa;;0,00\n;;0,05\n"
	if out != want {
		t.Fatalf("got %q want %q", out, want)
	}
}

func TestWriteCSVSingleEmptyCellIsNotABlankLine(t *testing.T) {
	tables := []Table{
		{Headers: []string{"Parceiro"}, Rows: [][]any{{""}, {"Parceiro A"}, {nil}}},
		{Headers: []string{"Total"}, Rows: [][]any{{Money(100)}}},
	}
	out := writeString(t, FormatCSV, tables)
	want := "\xEF\xBB\xBFParceiro\n\"\"\nParceiro A\n\"\"\n\nTotal\n1,00\n"
	if out != want {
		t.Fatalf("got %q want %q", out, want)
	}
}

func TestWriteCSVQuotesSpecialCharacters(t *testing.T) {
	tables := []Table{{
		Headers: []string{"Descrição", "Obs"},
		Rows:    [][]any{{`Festa; "junina"`, "linha1\nlinha2"}, {"a; b", "1,5"}},
	}}
	out := writeString(t, FormatCSV, tables)
	want := "\xEF\xBB\xBFDescrição;Obs\n\"Festa; \"\"junina\"\"\";\"linha1\nlinha2\"\n\"a; b\";1,5\n"
	if out != want {
		t.Fatalf("got %q want %q", out, want)
	}
}

func openXLSX(t *testing.T, data []byte) *excelize.File {
	t.Helper()
	file, err := excelize.OpenReader(bytes.NewReader(data))
	if err != nil {
		t.Fatalf("open xlsx: %v", err)
	}
	t.Cleanup(func() { _ = file.Close() })
	return file
}

func cellValue(t *testing.T, file *excelize.File, axis string, raw bool) string {
	t.Helper()
	value, err := file.GetCellValue(sheetName, axis, excelize.Options{RawCellValue: raw})
	if err != nil {
		t.Fatalf("GetCellValue(%s): %v", axis, err)
	}
	return value
}

func TestWriteXLSX(t *testing.T) {
	var buf bytes.Buffer
	if err := Write(&buf, FormatXLSX, sampleTables()); err != nil {
		t.Fatal(err)
	}
	file := openXLSX(t, buf.Bytes())

	sheets := file.GetSheetList()
	if len(sheets) != 1 || sheets[0] != "Relatório" {
		t.Fatalf("sheets = %v, want [Relatório]", sheets)
	}

	for axis, want := range map[string]string{
		"A1": "Data", "B1": "Descrição", "C1": "Valor", "D1": "Anexos",
		"B2": "Aluguel", "B3": "Estorno",
	} {
		if got := cellValue(t, file, axis, false); got != want {
			t.Errorf("%s = %q, want %q", axis, got, want)
		}
	}

	// Header is bold.
	styleID, err := file.GetCellStyle(sheetName, "A1")
	if err != nil {
		t.Fatal(err)
	}
	style, err := file.GetStyle(styleID)
	if err != nil {
		t.Fatal(err)
	}
	if style.Font == nil || !style.Font.Bold {
		t.Errorf("header A1 should be bold, style %+v", style)
	}

	// Amount is a number (not text) with two decimals formatting.
	if typ, _ := file.GetCellType(sheetName, "C2"); typ != excelize.CellTypeNumber && typ != excelize.CellTypeUnset {
		t.Errorf("C2 type = %v, want number", typ)
	}
	if got := cellValue(t, file, "C2", true); got != "1500.5" {
		t.Errorf("C2 raw = %q, want 1500.5", got)
	}
	if got := cellValue(t, file, "C3", true); got != "-19.99" {
		t.Errorf("C3 raw = %q, want -19.99", got)
	}
	if got := cellValue(t, file, "C2", false); got != "1,500.50" {
		t.Errorf("C2 formatted = %q, want 1,500.50", got)
	}

	// Date is a date cell: an Excel serial number shown as dd/mm/yyyy.
	// 2026-08-05 is serial 46239.
	if got := cellValue(t, file, "A2", true); got != "46239" {
		t.Errorf("A2 raw = %q, want serial 46239", got)
	}
	if got := cellValue(t, file, "A2", false); got != "05/08/2026" {
		t.Errorf("A2 formatted = %q, want 05/08/2026", got)
	}
	if got := cellValue(t, file, "A3", false); got != "31/12/2026" {
		t.Errorf("A3 formatted = %q, want 31/12/2026", got)
	}

	// Int column.
	if got := cellValue(t, file, "D2", true); got != "2" {
		t.Errorf("D2 = %q, want 2", got)
	}

	// Row 4 is blank, the totals table starts on row 5.
	rows, err := file.GetRows(sheetName)
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 7 {
		t.Fatalf("rows = %d (%q), want 7", len(rows), rows)
	}
	if len(rows[3]) != 0 {
		t.Errorf("row 4 should be blank, got %q", rows[3])
	}
	if got := cellValue(t, file, "A5", false); got != "Categoria" {
		t.Errorf("A5 = %q, want Categoria", got)
	}
	if got := cellValue(t, file, "B5", false); got != "Saldo" {
		t.Errorf("B5 = %q, want Saldo", got)
	}
	if got := cellValue(t, file, "A6", false); got != "Doações" {
		t.Errorf("A6 = %q", got)
	}
	if got := cellValue(t, file, "B6", true); got != "1000" {
		t.Errorf("B6 raw = %q, want 1000", got)
	}
	if got := cellValue(t, file, "A7", false); got != "Total" {
		t.Errorf("A7 = %q", got)
	}
	if got := cellValue(t, file, "B7", true); got != "-0.05" {
		t.Errorf("B7 raw = %q, want -0.05", got)
	}
}

func TestWriteXLSXStoresFormulaLikeTextAsText(t *testing.T) {
	var buf bytes.Buffer
	tables := []Table{{Headers: []string{"Descrição"}, Rows: [][]any{{"=1+1"}}}}
	if err := Write(&buf, FormatXLSX, tables); err != nil {
		t.Fatal(err)
	}
	file := openXLSX(t, buf.Bytes())
	formula, err := file.GetCellFormula(sheetName, "A2")
	if err != nil {
		t.Fatal(err)
	}
	if formula != "" {
		t.Errorf("A2 must not hold a formula, got %q", formula)
	}
	if got := cellValue(t, file, "A2", false); got != "=1+1" {
		t.Errorf("A2 = %q, want the literal text", got)
	}
}

func TestWriteXLSXNoTables(t *testing.T) {
	var buf bytes.Buffer
	if err := Write(&buf, FormatXLSX, nil); err != nil {
		t.Fatal(err)
	}
	file := openXLSX(t, buf.Bytes())
	if sheets := file.GetSheetList(); len(sheets) != 1 || sheets[0] != sheetName {
		t.Fatalf("sheets = %v", sheets)
	}
}

func TestWriteUnsupportedFormat(t *testing.T) {
	for _, format := range []string{"pdf", "", "CSV", "xls"} {
		var buf bytes.Buffer
		err := Write(&buf, format, sampleTables())
		if !errors.Is(err, ErrUnsupportedFormat) {
			t.Errorf("Write(%q) err = %v, want ErrUnsupportedFormat", format, err)
		}
		if buf.Len() != 0 {
			t.Errorf("Write(%q) wrote %d bytes", format, buf.Len())
		}
	}
}

func TestContentType(t *testing.T) {
	cases := map[string]string{
		FormatCSV:  "text/csv; charset=utf-8",
		FormatXLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
		"pdf":      "",
		"":         "",
	}
	for format, want := range cases {
		if got := ContentType(format); got != want {
			t.Errorf("ContentType(%q) = %q, want %q", format, got, want)
		}
	}
}

func TestFileName(t *testing.T) {
	at := time.Date(2026, time.March, 7, 9, 5, 3, 999, time.UTC)
	if got := FileName(at, FormatCSV); got != "relatorio-2026-03-07-09-05-03.csv" {
		t.Errorf("csv: got %q", got)
	}
	if got := FileName(at, FormatXLSX); got != "relatorio-2026-03-07-09-05-03.xlsx" {
		t.Errorf("xlsx: got %q", got)
	}
}

func TestFormatsList(t *testing.T) {
	if len(Formats) != 2 || Formats[0] != FormatCSV || Formats[1] != FormatXLSX {
		t.Fatalf("Formats = %v", Formats)
	}
}
