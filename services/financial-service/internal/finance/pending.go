package finance

import "sort"

// Pendências period values (docs/api/financeiro-rotas.md §1.3).
const (
	PeriodoAtrasadas  = "atrasadas"
	PeriodoHoje       = "hoje"
	PeriodoSeteDias   = "7d"
	PeriodoTrintaDias = "30d"
	PeriodoTodas      = "todas"
)

// PeriodosPermitidos is the allowed `period` query value set.
var PeriodosPermitidos = []string{PeriodoAtrasadas, PeriodoHoje, PeriodoSeteDias, PeriodoTrintaDias, PeriodoTodas}

// NoPeriodo decides whether a pending item falls inside the selected period.
// 7d/30d are inclusive of overdue items (due ≤ today + N): whoever opens the
// screen needs to see what is overdue first; the other periods are literal.
func NoPeriodo(date, period, today string) bool {
	switch period {
	case PeriodoAtrasadas:
		return date < today
	case PeriodoHoje:
		return date == today
	case PeriodoSeteDias:
		return date <= somaDias(today, 7)
	case PeriodoTrintaDias:
		return date <= somaDias(today, 30)
	default: // todas
		return true
	}
}

// PendingGroup is one bucket of the Pendências list: the literal "atrasadas"
// key (overdue, always first) or an ISO date.
type PendingGroup struct {
	Key   string
	Items []TxRow
}

// AgruparPendencias groups pending items by due date: sorted date asc then
// id asc, overdue dates collapsed under "atrasadas", groups in first-appearance
// order (so "atrasadas" comes first, then dates ascending).
func AgruparPendencias(rows []TxRow, today string) []PendingGroup {
	sorted := make([]TxRow, len(rows))
	copy(sorted, rows)
	sort.SliceStable(sorted, func(i, j int) bool {
		if sorted[i].Date != sorted[j].Date {
			return sorted[i].Date < sorted[j].Date
		}
		return sorted[i].ID < sorted[j].ID
	})
	var groups []PendingGroup
	indexByKey := map[string]int{}
	for _, row := range sorted {
		key := row.Date
		if row.Date < today {
			key = PeriodoAtrasadas
		}
		if position, ok := indexByKey[key]; ok {
			groups[position].Items = append(groups[position].Items, row)
			continue
		}
		indexByKey[key] = len(groups)
		groups = append(groups, PendingGroup{Key: key, Items: []TxRow{row}})
	}
	return groups
}

// Milestone is one point of the "Projeção do saldo" chart.
type Milestone struct {
	Milestone string
	Balance   int64
}

// ProjecaoSaldo renders the five fixed milestones (scope-filtered,
// period-independent). They are cumulative: each one adds every pending item
// due up to it, overdue included, so overdue debt never disappears from a
// later point (mock: calculos/pendencias.ts).
func ProjecaoSaldo(scopeRows []TxRow, currentBalance int64, today string) []Milestone {
	var overduePendents, todayPendents int64
	for _, row := range scopeRows {
		if row.Status != StatusPendente {
			continue
		}
		if row.Date < today {
			overduePendents += row.Sign()
		} else if row.Date == today {
			todayPendents += row.Sign()
		}
	}
	overdue := currentBalance + overduePendents
	return []Milestone{
		{Milestone: PeriodoAtrasadas, Balance: overdue},
		{Milestone: PeriodoHoje, Balance: overdue + todayPendents},
		{Milestone: "+7d", Balance: SaldoProjetado(scopeRows, today, 7)},
		{Milestone: "+14d", Balance: SaldoProjetado(scopeRows, today, 14)},
		{Milestone: "+30d", Balance: SaldoProjetado(scopeRows, today, 30)},
	}
}
