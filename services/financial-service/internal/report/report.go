// Package report writes tabular reports as downloadable files (CSV or XLSX).
// It knows nothing about transactions: callers hand it tables of typed
// values and pick a format.
package report

import (
	"errors"
	"fmt"
	"io"
	"time"
)

// Supported formats.
const (
	FormatCSV  = "csv"
	FormatXLSX = "xlsx"
)

// Formats lists every supported format, in the order error messages show them.
var Formats = []string{FormatCSV, FormatXLSX}

// ErrUnsupportedFormat is returned for any format outside Formats.
var ErrUnsupportedFormat = errors.New("formato de relatório não suportado")

// Money is an amount in cents. CSV writes it with a decimal comma ("1500,50");
// XLSX writes a number with two decimals.
type Money int64

// Date is a calendar date. CSV writes it as dd/mm/yyyy; XLSX writes a date cell.
type Date time.Time

// Table is a header row followed by data rows. A cell is a string, an int,
// a Money or a Date; anything else is written with fmt's %v.
type Table struct {
	Headers []string
	Rows    [][]any
}

// Write renders the tables, one after the other with a blank row between
// them, in the given format.
func Write(w io.Writer, format string, tables []Table) error {
	switch format {
	case FormatCSV:
		return writeCSV(w, tables)
	case FormatXLSX:
		return writeXLSX(w, tables)
	default:
		return fmt.Errorf("%w: %q", ErrUnsupportedFormat, format)
	}
}

// ContentType is the MIME type of a format ("" when unsupported).
func ContentType(format string) string {
	switch format {
	case FormatCSV:
		return "text/csv; charset=utf-8"
	case FormatXLSX:
		return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
	default:
		return ""
	}
}

// FileName is the download name of a report generated at the given instant:
// relatorio-<Y-m-d-H-i-s>.<format>.
func FileName(at time.Time, format string) string {
	return "relatorio-" + at.Format("2006-01-02-15-04-05") + "." + format
}
