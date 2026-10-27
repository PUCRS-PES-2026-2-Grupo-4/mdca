package finance

import (
	"sort"
	"strconv"
)

// SaldoPago is the signed paid balance: Σ sign(row) over paid rows
// (cancelled rows never reach it because they are not paid).
func SaldoPago(rows []TxRow) int64 {
	var balance int64
	for _, row := range rows {
		if row.Status == StatusPago {
			balance += row.Sign()
		}
	}
	return balance
}

// SaldoProjetado is the balance as of today + days: the paid balance plus
// pending items due in [today, today+days] plus the projected recurrences in
// the same window. Overdue pendents are excluded — they are today's debt,
// not forecast (mock comment in calculos/saldos.ts).
func SaldoProjetado(rows []TxRow, today string, days int) int64 {
	var active []TxRow
	for _, row := range rows {
		if row.Active() {
			active = append(active, row)
		}
	}
	balance := SaldoPago(active)
	upto := somaDias(today, days)
	for _, row := range active {
		if row.Status == StatusPendente && row.Date >= today && row.Date <= upto {
			balance += row.Sign()
		}
	}
	for _, representative := range UltimaDeCadaSerie(active) {
		projected := ProximasOcorrencias(representative, today, upto)
		balance += int64(len(projected)) * representative.Sign()
	}
	return balance
}

// seriesKey identifies a recurrence series: same type, category, project,
// amount and frequency. Two identical rows with different projects are two
// series (mock: calculos/recorrencias.ts).
func seriesKey(row TxRow) string {
	key := make([]byte, 0, 64)
	key = append(key, row.Type...)
	key = append(key, '|')
	key = append(key, formatID(row.CategoryID)...)
	key = append(key, '|')
	key = append(key, formatID(row.ProjectID)...)
	key = append(key, '|')
	key = append(key, FormatCents(row.AmountCents)...)
	key = append(key, '|')
	if row.Recurrence != nil {
		key = append(key, row.Recurrence.Frequency...)
	}
	return string(key)
}

// UltimaDeCadaSerie returns, for each active recurrence series, the row with
// the latest date — the only one that projects future occurrences.
func UltimaDeCadaSerie(rows []TxRow) []TxRow {
	representatives := map[string]TxRow{}
	for _, row := range rows {
		if row.Recurrence == nil || !row.Active() {
			continue
		}
		key := seriesKey(row)
		current, exists := representatives[key]
		if !exists || row.Date > current.Date {
			representatives[key] = row
		}
	}
	series := make([]TxRow, 0, len(representatives))
	for _, row := range representatives {
		series = append(series, row)
	}
	sort.Slice(series, func(i, j int) bool {
		if series[i].Date != series[j].Date {
			return series[i].Date < series[j].Date
		}
		return series[i].ID < series[j].ID
	})
	return series
}

func formatID(id int64) string {
	return strconv.FormatInt(id, 10)
}
