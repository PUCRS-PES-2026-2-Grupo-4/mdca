package report

import (
	"encoding/csv"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
)

// utf8BOM makes Excel open the file as UTF-8 (accents in "Descrição", "Saída").
const utf8BOM = "\xEF\xBB\xBF"

func writeCSV(w io.Writer, tables []Table) error {
	if _, err := io.WriteString(w, utf8BOM); err != nil {
		return err
	}
	out := csv.NewWriter(w)
	// Planilhas em pt-BR leem "," como decimal, então o separador de campo é ";".
	out.Comma = ';'
	for i, table := range tables {
		if i > 0 {
			if err := out.Write(nil); err != nil {
				return err
			}
		}
		if err := out.Write(table.Headers); err != nil {
			return err
		}
		for _, row := range table.Rows {
			record := make([]string, len(row))
			for j, cell := range row {
				record[j] = csvCell(cell)
			}
			if err := writeRecord(out, w, record); err != nil {
				return err
			}
		}
	}
	out.Flush()
	return out.Error()
}

// writeRecord writes one data row. encoding/csv writes a row made of a single
// empty field as a blank line, which readers skip and which looks like the
// separator between tables, so that row is written as "" instead.
func writeRecord(out *csv.Writer, w io.Writer, record []string) error {
	if len(record) != 1 || record[0] != "" {
		return out.Write(record)
	}
	out.Flush()
	if err := out.Error(); err != nil {
		return err
	}
	_, err := io.WriteString(w, "\"\"\n")
	return err
}

func csvCell(cell any) string {
	switch value := cell.(type) {
	case string:
		return neutralizeFormula(value)
	case int:
		return strconv.Itoa(value)
	case Money:
		return strings.Replace(finance.FormatCents(int64(value)), ".", ",", 1)
	case Date:
		return time.Time(value).Format("02/01/2006")
	case nil:
		return ""
	default:
		return neutralizeFormula(fmt.Sprint(value))
	}
}

// neutralizeFormula keeps spreadsheet apps from evaluating user text (e.g. a
// description starting with "=") as a formula (CSV injection): such cells
// get a leading apostrophe.
func neutralizeFormula(text string) string {
	if text != "" && strings.ContainsRune("=+-@\t\r", rune(text[0])) {
		return "'" + text
	}
	return text
}
