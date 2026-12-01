package finance

// Transaction types (Portuguese enum values kept end to end — decision in
// docs/plans/financeiro-api.md).
const (
	TypeEntrada   = "entrada"
	TypeSaida     = "saida"
	TypePlanejado = "planejado"

	StatusPago      = "pago"
	StatusPendente  = "pendente"
	StatusCancelado = "cancelado"

	FrequencyMensal    = "mensal"
	FrequencyQuinzenal = "quinzenal"
	FrequencySemanal   = "semanal"

	EndModeNunca       = "nunca"
	EndModeOcorrencias = "ocorrencias"
	EndModeData        = "data"

	PeriodMensal    = "Mensal"
	PeriodSemestral = "Semestral"
	PeriodAnual     = "Anual"
)

// Recurrence is the persisted recurrence of a transaction
// (frequency + end rule; future occurrences are projected, never materialized).
type Recurrence struct {
	Frequency string
	EndMode   string
	EndValue  string // occurrence count or end date; "" when EndMode is "nunca"
}

// TxRow is the calculation-level view of a transaction. Names are decoration
// and live in the handlers; calculations only need ids, money, dates and the
// recurrence.
type TxRow struct {
	ID          int64
	Type        string
	Status      string
	AmountCents int64
	Date        string // yyyy-mm-dd
	CategoryID  int64
	ProjectID   int64
	AccountID   int64
	Recurrence  *Recurrence
}

// Active reports whether the row participates in aggregates (cancelled rows
// contribute to nothing).
func (row TxRow) Active() bool {
	return row.Status != StatusCancelado
}

// Sign is +amount for entradas and -amount for saídas and planejados.
func (row TxRow) Sign() int64 {
	if row.Type == TypeEntrada {
		return row.AmountCents
	}
	return -row.AmountCents
}

// Recurring reports whether the row belongs to a recurrence series.
func (row TxRow) Recurring() bool {
	return row.Recurrence != nil
}

// Metrics are the four cards of the Lançamentos screen, computed over one
// filtered set (docs/api/financeiro-rotas.md §1.2).
type Metrics struct {
	Income     int64 // paid income
	Expenses   int64 // paid expenses
	Balance    int64 // income - expenses
	Receivable int64 // pending entradas
	Payable    int64 // pending saídas and planejados
}

// CalcMetrics computes the search metrics over the given rows. Cancelled rows
// contribute nothing.
func CalcMetrics(rows []TxRow) Metrics {
	var metrics Metrics
	for _, row := range rows {
		switch {
		case row.Status == StatusPago && row.Type == TypeEntrada:
			metrics.Income += row.AmountCents
		case row.Status == StatusPago && row.Type == TypeSaida:
			metrics.Expenses += row.AmountCents
		case row.Status == StatusPendente && row.Type == TypeEntrada:
			metrics.Receivable += row.AmountCents
		case row.Status == StatusPendente:
			metrics.Payable += row.AmountCents
		}
	}
	metrics.Balance = metrics.Income - metrics.Expenses
	return metrics
}
