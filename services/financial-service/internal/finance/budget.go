package finance

import (
	"fmt"
	"time"
)

// parseStrictDay validates yyyy-mm-dd as a real calendar date.
func parseStrictDay(value string) (time.Time, error) {
	parsed, err := time.Parse(dateLayout, value)
	if err != nil {
		return time.Time{}, err
	}
	if parsed.Format(dateLayout) != value {
		return time.Time{}, fmt.Errorf("data inválida")
	}
	return parsed, nil
}

// JanelaOrcamento is the inclusive date window a budget covers for a
// reference month (mock: calculos/orcamentos.ts). Mensal is the literal
// month upper bound `yyyy-mm-31`, which works because comparisons are
// lexicographic over real dates.
func JanelaOrcamento(period, month string) (from, to string, err error) {
	if err := ValidarEnum("period", []string{period}, []string{PeriodMensal, PeriodSemestral, PeriodAnual}); err != nil {
		return "", "", err
	}
	if err := ValidarMes("month", month); err != nil {
		return "", "", err
	}
	year := month[:4]
	monthNumber := int(month[5]-'0')*10 + int(month[6]-'0')
	switch period {
	case PeriodAnual:
		return year + "-01-01", year + "-12-31", nil
	case PeriodSemestral:
		if monthNumber <= 6 {
			return year + "-01-01", year + "-06-30", nil
		}
		return year + "-07-01", year + "-12-31", nil
	default: // Mensal
		return month + "-01", month + "-31", nil
	}
}

// BudgetUsage is the derived state of a budget inside its window over the
// project's transactions (mock: calculos/orcamentos.ts).
type BudgetUsage struct {
	Realized int64 // paid saidas
	Planned  int64 // pending saidas + planejados
	Income   int64 // paid entradas
}

// CalcularUso sums a project's transactions inside the window.
// Cancelled rows are in the candidate set but never counted (each subset
// filters by status, which excludes them).
func CalcularUso(rows []TxRow, from, to string) BudgetUsage {
	var usage BudgetUsage
	for _, row := range rows {
		if row.Date < from || row.Date > to {
			continue
		}
		switch {
		case row.Status == StatusPago && row.Type == TypeSaida:
			usage.Realized += row.AmountCents
		case row.Status == StatusPendente && row.Type != TypeEntrada:
			usage.Planned += row.AmountCents
		case row.Status == StatusPago && row.Type == TypeEntrada:
			usage.Income += row.AmountCents
		}
	}
	return usage
}
