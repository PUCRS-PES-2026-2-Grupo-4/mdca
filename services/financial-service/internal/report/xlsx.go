package report

import (
	"fmt"
	"io"
	"time"

	"github.com/xuri/excelize/v2"
)

const (
	sheetName  = "Relatório"
	moneyStyle = "#,##0.00"
	dateStyle  = "dd/mm/yyyy"
	// colWidth fits a date, an amount or a short name without wrapping.
	colWidth = 18
)

type xlsxStyles struct {
	header, money, date int
}

func writeXLSX(w io.Writer, tables []Table) (err error) {
	file := excelize.NewFile()
	defer func() {
		if closeErr := file.Close(); err == nil {
			err = closeErr
		}
	}()

	if err := file.SetSheetName(file.GetSheetName(0), sheetName); err != nil {
		return err
	}
	styles, err := newXLSXStyles(file)
	if err != nil {
		return err
	}
	stream, err := file.NewStreamWriter(sheetName)
	if err != nil {
		return err
	}
	if columns := widestTable(tables); columns > 0 {
		if err := stream.SetColWidth(1, columns, colWidth); err != nil {
			return err
		}
	}

	line := 1
	for i, table := range tables {
		if i > 0 {
			line++ // blank row between tables
		}
		header := make([]any, len(table.Headers))
		for j, title := range table.Headers {
			header[j] = excelize.Cell{StyleID: styles.header, Value: title}
		}
		if err := writeXLSXRow(stream, line, header); err != nil {
			return err
		}
		line++
		for _, row := range table.Rows {
			cells := make([]any, len(row))
			for j, cell := range row {
				cells[j] = xlsxCell(cell, styles)
			}
			if err := writeXLSXRow(stream, line, cells); err != nil {
				return err
			}
			line++
		}
	}
	if err := stream.Flush(); err != nil {
		return err
	}
	return file.Write(w)
}

func newXLSXStyles(file *excelize.File) (xlsxStyles, error) {
	var styles xlsxStyles
	var err error
	if styles.header, err = file.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true}}); err != nil {
		return styles, err
	}
	money := moneyStyle
	if styles.money, err = file.NewStyle(&excelize.Style{CustomNumFmt: &money}); err != nil {
		return styles, err
	}
	day := dateStyle
	if styles.date, err = file.NewStyle(&excelize.Style{CustomNumFmt: &day}); err != nil {
		return styles, err
	}
	return styles, nil
}

func writeXLSXRow(stream *excelize.StreamWriter, line int, cells []any) error {
	axis, err := excelize.CoordinatesToCellName(1, line)
	if err != nil {
		return err
	}
	return stream.SetRow(axis, cells)
}

// xlsxCell keeps numbers and dates typed, so the spreadsheet can sum and sort
// them. Strings are stored as text, never as formulas.
func xlsxCell(cell any, styles xlsxStyles) any {
	switch value := cell.(type) {
	case string:
		return excelize.Cell{Value: value}
	case int:
		return excelize.Cell{Value: value}
	case Money:
		return excelize.Cell{StyleID: styles.money, Value: float64(value) / 100}
	case Date:
		day := time.Time(value)
		return excelize.Cell{StyleID: styles.date, Value: time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, time.UTC)}
	case nil:
		return nil
	default:
		return excelize.Cell{Value: fmt.Sprint(value)}
	}
}

func widestTable(tables []Table) int {
	widest := 0
	for _, table := range tables {
		widest = max(widest, len(table.Headers))
	}
	return widest
}
