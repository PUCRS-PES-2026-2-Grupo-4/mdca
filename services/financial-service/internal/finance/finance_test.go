package finance

import (
	"strings"
	"testing"
)

func TestParseCents(t *testing.T) {
	valid := map[string]int64{
		"1500.50": 150050,
		"1500":    150000,
		"250":     25000,
		"0.05":    5,
		"0.00":    0,
		"0.1":     10,
	}
	for input, want := range valid {
		got, err := ParseCents(input)
		if err != nil {
			t.Errorf("ParseCents(%q) error: %v", input, err)
			continue
		}
		if got != want {
			t.Errorf("ParseCents(%q) = %d, want %d", input, got, want)
		}
	}
	invalid := []string{"", "mil", "1.000,00", "1.1234", "-1", "+5", "1234567890123", "1.", ".5", "1.2.3"}
	for _, input := range invalid {
		if got, err := ParseCents(input); err == nil {
			t.Errorf("ParseCents(%q) = %d, want error", input, got)
		}
	}
}

func TestFormatAndReais(t *testing.T) {
	if got := FormatCents(150050); got != "1500.50" {
		t.Errorf("FormatCents = %q", got)
	}
	if got := FormatCents(-700000); got != "-7000.00" {
		t.Errorf("FormatCents negative = %q", got)
	}
	if got := FormatCents(0); got != "0.00" {
		t.Errorf("FormatCents zero = %q", got)
	}
	reais := map[int64]string{
		180000:      "R$ 1.800,00",
		2850000:     "R$ 28.500,00",
		50:          "R$ 0,50",
		12345678900: "R$ 123.456.789,00",
	}
	for cents, want := range reais {
		if got := Reais(cents); got != want {
			t.Errorf("Reais(%d) = %q, want %q", cents, got, want)
		}
	}
}

func TestCalcMetrics(t *testing.T) {
	rows := []TxRow{
		{ID: 1, Type: TypeEntrada, Status: StatusPago, AmountCents: 90000},
		{ID: 2, Type: TypeSaida, Status: StatusPago, AmountCents: 45000},
		{ID: 3, Type: TypeSaida, Status: StatusPendente, AmountCents: 12000},
		{ID: 4, Type: TypeEntrada, Status: StatusPendente, AmountCents: 8000},
		{ID: 5, Type: TypePlanejado, Status: StatusPendente, AmountCents: 5000},
		{ID: 6, Type: TypeEntrada, Status: StatusCancelado, AmountCents: 99999},
	}
	metrics := CalcMetrics(rows)
	if metrics.Income != 90000 || metrics.Expenses != 45000 || metrics.Balance != 45000 || metrics.Receivable != 8000 || metrics.Payable != 17000 {
		t.Errorf("CalcMetrics = %+v", metrics)
	}
}

func TestSaldoPago(t *testing.T) {
	rows := []TxRow{
		{Type: TypeEntrada, Status: StatusPago, AmountCents: 100000},
		{Type: TypeSaida, Status: StatusPago, AmountCents: 30000},
		{Type: TypeSaida, Status: StatusPendente, AmountCents: 30000},
		{Type: TypeEntrada, Status: StatusCancelado, AmountCents: 50000},
	}
	if got := SaldoPago(rows); got != 70000 {
		t.Errorf("SaldoPago = %d, want 70000", got)
	}
}

func TestSaldoProjetadoIncludesOverdueAndAddsRecurrences(t *testing.T) {
	today := "2026-08-25"
	rows := []TxRow{
		{ID: 1, Type: TypeEntrada, Status: StatusPago, AmountCents: 50000},
		{ID: 2, Type: TypeSaida, Status: StatusPendente, AmountCents: 500, Date: "2026-08-01"},  // overdue → in
		{ID: 3, Type: TypeSaida, Status: StatusPendente, AmountCents: 300, Date: "2026-08-30"},  // in window
		{ID: 4, Type: TypeSaida, Status: StatusPendente, AmountCents: 9999, Date: "2026-10-01"}, // beyond window
		{
			ID: 5, Type: TypeSaida, Status: StatusPendente, AmountCents: 10000, Date: "2026-08-20", // overdue → in
			Recurrence: &Recurrence{Frequency: FrequencySemanal, EndMode: EndModeNunca},
		},
	}
	// Weekly series from 2026-08-20: 08-27, 09-03, 09-10, 09-17, 09-24 in the
	// (today, +30d] window → 5 × -10000. Plus paid 50000 and pendents
	// -500 -300 -10000.
	got := SaldoProjetado(rows, today, 30)
	want := int64(50000 - 500 - 300 - 10000 - 5*10000)
	if got != want {
		t.Errorf("SaldoProjetado = %d, want %d", got, want)
	}
}

func TestUltimaDeCadaSerie(t *testing.T) {
	recurrence := &Recurrence{Frequency: FrequencyMensal, EndMode: EndModeNunca}
	rows := []TxRow{
		{ID: 1, Type: TypeSaida, CategoryID: 3, ProjectID: 1, AmountCents: 1000, Date: "2026-08-05", Status: StatusPendente, Recurrence: recurrence},
		{ID: 2, Type: TypeSaida, CategoryID: 3, ProjectID: 1, AmountCents: 1000, Date: "2026-07-05", Status: StatusPendente, Recurrence: recurrence},
		{ID: 3, Type: TypeSaida, CategoryID: 3, ProjectID: 2, AmountCents: 1000, Date: "2026-08-05", Status: StatusPendente, Recurrence: recurrence},  // other project → other series
		{ID: 4, Type: TypeSaida, CategoryID: 3, ProjectID: 1, AmountCents: 1000, Date: "2026-09-05", Status: StatusCancelado, Recurrence: recurrence}, // cancelled → skipped
		{ID: 5, Type: TypeSaida, CategoryID: 3, ProjectID: 1, AmountCents: 1000, Date: "2026-08-06", Status: StatusPago},                              // no recurrence → skipped
	}
	series := UltimaDeCadaSerie(rows)
	if len(series) != 2 {
		t.Fatalf("UltimaDeCadaSerie len = %d, want 2", len(series))
	}
	byProject := map[int64]TxRow{}
	for _, row := range series {
		byProject[row.ProjectID] = row
	}
	if byProject[1].ID != 1 {
		t.Errorf("project 1 representative = %d, want 1 (latest non-cancelled date)", byProject[1].ID)
	}
	if byProject[2].ID != 3 {
		t.Errorf("project 2 representative = %d, want 3", byProject[2].ID)
	}
}

func TestProximasOcorrencias(t *testing.T) {
	cases := []struct {
		name  string
		row   TxRow
		desde string
		ate   string
		want  []string
	}{
		{
			name: "mensal recomputes from base date (JS month-overflow parity)",
			row: TxRow{Date: "2026-01-31", Type: TypeSaida, AmountCents: 100,
				Recurrence: &Recurrence{Frequency: FrequencyMensal, EndMode: EndModeNunca}},
			desde: "2026-01-31", ate: "2026-12-31",
			want: []string{"2026-03-03", "2026-03-31", "2026-05-01", "2026-05-31", "2026-07-01", "2026-07-31", "2026-08-31", "2026-10-01", "2026-10-31", "2026-12-01", "2026-12-31"},
		},
		{
			name: "seed folha inside window",
			row: TxRow{Date: "2026-08-05", Type: TypeSaida, AmountCents: 100,
				Recurrence: &Recurrence{Frequency: FrequencyMensal, EndMode: EndModeNunca}},
			desde: "2026-08-25", ate: "2026-09-24",
			want: []string{"2026-09-05"},
		},
		{
			name: "ocorrencias caps the series",
			row: TxRow{Date: "2026-08-20", Type: TypeSaida, AmountCents: 100,
				Recurrence: &Recurrence{Frequency: FrequencySemanal, EndMode: EndModeOcorrencias, EndValue: "3"}},
			desde: "2026-08-20", ate: "2026-12-31",
			want: []string{"2026-08-27", "2026-09-03"},
		},
		{
			name: "data cutoff",
			row: TxRow{Date: "2026-08-20", Type: TypeSaida, AmountCents: 100,
				Recurrence: &Recurrence{Frequency: FrequencyQuinzenal, EndMode: EndModeData, EndValue: "2026-09-10"}},
			desde: "2026-08-20", ate: "2026-12-31",
			want: []string{"2026-09-03"},
		},
		{
			name:  "no recurrence",
			row:   TxRow{Date: "2026-08-20", Type: TypeSaida, AmountCents: 100},
			desde: "2026-08-20", ate: "2026-12-31",
			want: nil,
		},
	}
	for _, testCase := range cases {
		t.Run(testCase.name, func(t *testing.T) {
			got := ProximasOcorrencias(testCase.row, testCase.desde, testCase.ate)
			if strings.Join(got, ",") != strings.Join(testCase.want, ",") {
				t.Errorf("ProximasOcorrencias = %v, want %v", got, testCase.want)
			}
		})
	}
}

func TestProximaOcorrencia(t *testing.T) {
	mensal := &Recurrence{Frequency: FrequencyMensal, EndMode: EndModeNunca}
	next, ok := ProximaOcorrencia(TxRow{Date: "2026-08-05", Type: TypeSaida, AmountCents: 100, Recurrence: mensal})
	if !ok || next.Date != "2026-09-05" {
		t.Errorf("mensal next = %+v, ok=%v; want 2026-09-05 (payment date must not matter)", next, ok)
	}

	counted := &Recurrence{Frequency: FrequencyMensal, EndMode: EndModeOcorrencias, EndValue: "2"}
	next, ok = ProximaOcorrencia(TxRow{Date: "2026-08-05", Recurrence: counted})
	if !ok || next.Date != "2026-09-05" || next.Recurrence.EndValue != "1" {
		t.Errorf("ocorrencias(2) next = %+v, ok=%v", next, ok)
	}

	last := &Recurrence{Frequency: FrequencyMensal, EndMode: EndModeOcorrencias, EndValue: "1"}
	if _, ok = ProximaOcorrencia(TxRow{Date: "2026-08-05", Recurrence: last}); ok {
		t.Error("ocorrencias(1) consumed, want ok=false")
	}

	byDate := &Recurrence{Frequency: FrequencyMensal, EndMode: EndModeData, EndValue: "2026-09-01"}
	if _, ok = ProximaOcorrencia(TxRow{Date: "2026-08-05", Recurrence: byDate}); ok {
		t.Error("data cutoff 2026-09-01 vs next 2026-09-05, want consumed")
	}
	if next, ok = ProximaOcorrencia(TxRow{Date: "2026-08-05", Recurrence: &Recurrence{Frequency: FrequencyMensal, EndMode: EndModeData, EndValue: "2026-12-31"}}); !ok || next.Date != "2026-09-05" {
		t.Errorf("data cutoff in range = %+v, ok=%v", next, ok)
	}

	if _, ok = ProximaOcorrencia(TxRow{Date: "2026-08-05"}); ok {
		t.Error("non-recurring consumed, want ok=false")
	}
}

func TestNormalizarAndSearch(t *testing.T) {
	if got := Normalizar("Doação — Instituto HORIZONTE"); got != "doacao — instituto horizonte" {
		t.Errorf("Normalizar = %q", got)
	}
	if !SearchIn("Doação — Instituto HORIZONTE", Normalizar("DOAÇÃO")) {
		t.Error("accent-insensitive search failed")
	}
	if SearchIn("Doação mensal", Normalizar("folha")) {
		t.Error("search matched unrelated description")
	}
	if !SearchIn("qualquer coisa", "") {
		t.Error("empty query should match everything")
	}
}

func TestSlug(t *testing.T) {
	for input, want := range map[string]string{
		"Reforço Escolar":            "reforco-escolar",
		"  Doação — Instituto 2026!": "doacao-instituto-2026",
		"Futsal/Comunitário--A":      "futsal-comunitario-a",
		"—":                          "",
		"":                           "",
	} {
		if got := Slug(input); got != want {
			t.Errorf("Slug(%q) = %q, want %q", input, got, want)
		}
	}
}

func TestPercent(t *testing.T) {
	cases := []struct {
		part, total int64
		want        float64
	}{
		{0, 0, 0},
		{1, 3, 33.3},
		{2, 3, 66.7},
		{60500, 78690, 76.9},
		{150, 100, 150}, // not capped
	}
	for _, testCase := range cases {
		if got := Percent(testCase.part, testCase.total); got != testCase.want {
			t.Errorf("Percent(%d, %d) = %v, want %v", testCase.part, testCase.total, got, testCase.want)
		}
	}
}

func TestJanelaOrcamento(t *testing.T) {
	cases := []struct {
		period, month string
		from, to      string
	}{
		{PeriodMensal, "2026-08", "2026-08-01", "2026-08-31"},
		{PeriodSemestral, "2026-03", "2026-01-01", "2026-06-30"},
		{PeriodSemestral, "2026-08", "2026-07-01", "2026-12-31"},
		{PeriodAnual, "2026-08", "2026-01-01", "2026-12-31"},
	}
	for _, testCase := range cases {
		from, to, err := JanelaOrcamento(testCase.period, testCase.month)
		if err != nil {
			t.Errorf("JanelaOrcamento(%s, %s): %v", testCase.period, testCase.month, err)
			continue
		}
		if from != testCase.from || to != testCase.to {
			t.Errorf("JanelaOrcamento(%s, %s) = [%s, %s], want [%s, %s]",
				testCase.period, testCase.month, from, to, testCase.from, testCase.to)
		}
	}
	if _, _, err := JanelaOrcamento("Semanal", "2026-08"); err == nil {
		t.Error("invalid period accepted")
	}
	if _, _, err := JanelaOrcamento(PeriodMensal, "2026-13"); err == nil {
		t.Error("invalid month accepted")
	}
}

func TestCalcularUso(t *testing.T) {
	rows := []TxRow{
		{Type: TypeSaida, Status: StatusPago, AmountCents: 28500, Date: "2026-08-10"},
		{Type: TypeSaida, Status: StatusPendente, AmountCents: 5600, Date: "2026-08-20"},
		{Type: TypeEntrada, Status: StatusPago, AmountCents: 48000, Date: "2026-08-01"},
		{Type: TypeSaida, Status: StatusPago, AmountCents: 7000, Date: "2026-07-31"}, // outside Mensal window
		{Type: TypeSaida, Status: StatusCancelado, AmountCents: 9000, Date: "2026-08-15"},
	}
	usage := CalcularUso(rows, "2026-08-01", "2026-08-31")
	if usage.Realized != 28500 || usage.Planned != 5600 || usage.Income != 48000 {
		t.Errorf("CalcularUso = %+v", usage)
	}
}

func TestNoPeriodo(t *testing.T) {
	today := "2026-08-25"
	cases := []struct {
		date, period string
		want         bool
	}{
		{"2026-08-24", PeriodoAtrasadas, true},
		{"2026-08-25", PeriodoAtrasadas, false}, // strict: today is not overdue
		{"2026-08-25", PeriodoHoje, true},
		{"2026-08-26", PeriodoHoje, false},
		{"2026-08-01", PeriodoSeteDias, true}, // overdue included
		{"2026-09-01", PeriodoSeteDias, true}, // today + 7
		{"2026-09-02", PeriodoSeteDias, false},
		{"2026-09-24", PeriodoTrintaDias, true},
		{"2026-09-25", PeriodoTrintaDias, false},
		{"2030-01-01", PeriodoTodas, true},
	}
	for _, testCase := range cases {
		if got := NoPeriodo(testCase.date, testCase.period, today); got != testCase.want {
			t.Errorf("NoPeriodo(%s, %s) = %v, want %v", testCase.date, testCase.period, got, testCase.want)
		}
	}
}

func TestAgruparPendencias(t *testing.T) {
	today := "2026-08-25"
	rows := []TxRow{
		{ID: 9, Date: "2026-08-28"},
		{ID: 7, Date: "2026-08-24"},
		{ID: 8, Date: "2026-08-26"},
		{ID: 6, Date: "2026-08-20"},
		{ID: 10, Date: "2026-08-26"}, // same date → after id 8
	}
	groups := AgruparPendencias(rows, today)
	if len(groups) != 3 {
		t.Fatalf("groups = %d, want 3", len(groups))
	}
	if groups[0].Key != "atrasadas" {
		t.Errorf("first group = %q, want atrasadas", groups[0].Key)
	}
	if len(groups[0].Items) != 2 || groups[0].Items[0].ID != 6 || groups[0].Items[1].ID != 7 {
		t.Errorf("atrasadas items = %+v, want [6 7] (date asc, id asc)", groups[0].Items)
	}
	if groups[1].Key != "2026-08-26" || groups[1].Items[0].ID != 8 || groups[1].Items[1].ID != 10 {
		t.Errorf("group 2 = %+v", groups[1])
	}
	if groups[2].Key != "2026-08-28" {
		t.Errorf("group 3 key = %q", groups[2].Key)
	}
}

func TestProjecaoSaldo(t *testing.T) {
	today := "2026-08-25"
	scope := []TxRow{
		{ID: 1, Type: TypeEntrada, Status: StatusPago, AmountCents: 3551000},
		{ID: 2, Type: TypeSaida, Status: StatusPendente, AmountCents: 500000, Date: "2026-08-01"}, // overdue
		{ID: 3, Type: TypeSaida, Status: StatusPendente, AmountCents: 200000, Date: "2026-08-26"}, // +7d
		{ID: 4, Type: TypeSaida, Status: StatusPendente, AmountCents: 300000, Date: "2026-09-15"}, // +30d
	}
	current := SaldoPago(scope) // 3551000
	milestones := ProjecaoSaldo(scope, current, today)
	if len(milestones) != 5 {
		t.Fatalf("milestones = %d", len(milestones))
	}
	if milestones[0].Milestone != "atrasadas" || milestones[0].Balance != current-500000 {
		t.Errorf("atrasadas = %+v", milestones[0])
	}
	if milestones[1].Balance != current-500000 {
		t.Errorf("hoje = %+v", milestones[1])
	}
	if milestones[2].Balance != current-700000 {
		t.Errorf("+7d = %+v", milestones[2])
	}
	if milestones[3].Balance != current-700000 { // 09-15 beyond +14d (2026-09-08)
		t.Errorf("+14d = %+v", milestones[3])
	}
	if milestones[4].Balance != current-1000000 {
		t.Errorf("+30d = %+v; overdue must stay in every later milestone", milestones[4])
	}
}

// Regression: real data from 2026-12-01 had the chart rise from atrasadas to
// hoje (overdue debt dropped) and hoje ignoring the pendent due today.
func TestProjecaoSaldoKeepsOverdueAndDueToday(t *testing.T) {
	today := "2026-12-01"
	scope := []TxRow{
		{ID: 1, Type: TypeEntrada, Status: StatusPago, AmountCents: 1065000, Date: "2026-11-10"},
		{ID: 2, Type: TypeSaida, Status: StatusPendente, AmountCents: 10000, Date: "2026-11-25"},  // overdue
		{ID: 3, Type: TypeSaida, Status: StatusPendente, AmountCents: 25000, Date: "2026-12-01"},  // today
		{ID: 4, Type: TypeSaida, Status: StatusPendente, AmountCents: 200000, Date: "2026-12-05"}, // +7d
		{ID: 5, Type: TypeSaida, Status: StatusCancelado, AmountCents: 99900, Date: "2026-12-03"},
	}
	milestones := ProjecaoSaldo(scope, SaldoPago(scope), today)
	want := []Milestone{
		{Milestone: "atrasadas", Balance: 1055000},
		{Milestone: "hoje", Balance: 1030000},
		{Milestone: "+7d", Balance: 830000},
		{Milestone: "+14d", Balance: 830000},
		{Milestone: "+30d", Balance: 830000},
	}
	for i := range want {
		if milestones[i] != want[i] {
			t.Errorf("milestone %d = %+v, want %+v", i, milestones[i], want[i])
		}
	}
	if got := SaldoProjetado(scope, today, 30); got != 830000 {
		t.Errorf("SaldoProjetado 30d = %d, want 830000 (= +30d milestone)", got)
	}
}

func TestParamMessages(t *testing.T) {
	if err := ValidarMes("month", "2026-13"); err == nil || err.Error() != `month inválido: "2026-13". Use yyyy-mm.` {
		t.Errorf("month error = %v", err)
	}
	if err := ValidarData("from", "25/08/2026"); err == nil || err.Error() != `from inválido: "25/08/2026". Use yyyy-mm-dd.` {
		t.Errorf("from error = %v", err)
	}
	if err := ValidarEnum("type", Lista("receita"), []string{TypeEntrada, TypeSaida, TypePlanejado}); err == nil ||
		err.Error() != `type inválido: "receita". Use entrada, saida, planejado.` {
		t.Errorf("type error = %v", err)
	}
	if err := ValidarIds("categoryId", Lista("abc")); err == nil || err.Error() != `categoryId inválido: "abc".` {
		t.Errorf("categoryId error = %v", err)
	}
	if err := ValidarEnum("overLimit", []string{"maybe"}, []string{"true", "false"}); err == nil ||
		err.Error() != `overLimit inválido: "maybe". Use true, false.` {
		t.Errorf("overLimit error = %v", err)
	}
	if got := Lista(" 1 , 3 ,, "); strings.Join(got, ",") != "1,3" {
		t.Errorf("Lista = %v", got)
	}
	if Lista("") != nil {
		t.Error("Lista('') should be nil")
	}
}
