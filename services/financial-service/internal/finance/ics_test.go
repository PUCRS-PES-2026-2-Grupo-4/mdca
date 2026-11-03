package finance

import (
	"strings"
	"testing"
)

func TestGerarICS(t *testing.T) {
	events := []IcsEvent{
		{
			ID: 77, Date: "2026-08-24", Type: TypeSaida,
			Description:  "Aluguel,condominio; s/ retenção \\teste",
			AmountCents:  180000,
			ProjectName:  "Reforço Escolar",
			CategoryName: "Estrutura",
		},
		{
			ID: 79, Date: "2026-09-05", Type: TypeEntrada,
			Description:  "Doação mensal — Parceiro A",
			AmountCents:  100000,
			ProjectName:  "Geral",
			CategoryName: "Doações",
		},
	}
	output := string(GerarICS(events, "2026-08-25"))

	if !strings.HasPrefix(output, "BEGIN:VCALENDAR\r\n") || !strings.HasSuffix(output, "END:VCALENDAR\r\n") {
		t.Errorf("calendar envelope wrong:\n%q", output)
	}
	for _, header := range []string{
		"VERSION:2.0\r\n",
		"PRODID:-//MDCA//Financeiro//PT-BR\r\n",
		"CALSCALE:GREGORIAN\r\n",
		"METHOD:PUBLISH\r\n",
		"X-WR-CALNAME:Pendências financeiras\r\n",
	} {
		if !strings.Contains(output, header) {
			t.Errorf("missing header %q", header)
		}
	}
	if strings.Count(output, "BEGIN:VEVENT") != 2 {
		t.Errorf("VEVENT count = %d", strings.Count(output, "BEGIN:VEVENT"))
	}
	if !strings.Contains(output, "UID:pendencia-77-20260824@mdca\r\n") {
		t.Error("missing UID")
	}
	if !strings.Contains(output, "DTSTAMP:20260825T000000Z\r\n") {
		t.Error("missing DTSTAMP")
	}
	if !strings.Contains(output, "DTSTART;VALUE=DATE:20260824\r\n") || !strings.Contains(output, "DTEND;VALUE=DATE:20260825\r\n") {
		t.Error("all-day DTSTART/DTEND wrong")
	}
	if !strings.Contains(output, `SUMMARY:A pagar: Aluguel\,condominio\; s/ retenção \\teste (R$ 1.800\,00)`) {
		t.Errorf("escaped SUMMARY missing:\n%s", output)
	}
	if !strings.Contains(output, `SUMMARY:A receber: Doação mensal — Parceiro A (R$ 1.000\,00)`) {
		t.Error("entrada SUMMARY should say A receber")
	}
	if !strings.Contains(output, `DESCRIPTION:Reforço Escolar · Estrutura`) {
		t.Error("DESCRIPTION wrong")
	}
	if !strings.Contains(output, "TRANSP:TRANSPARENT\r\n") {
		t.Error("missing TRANSP")
	}
}

func TestGerarICSEscapesLineBreaks(t *testing.T) {
	events := []IcsEvent{{
		ID: 1, Date: "2026-09-01", Type: TypeSaida,
		Description:  "linha 1\r\nlinha 2\rlinha 3\nlinha 4",
		AmountCents:  100,
		ProjectName:  "Geral",
		CategoryName: "Diversos",
	}}
	output := string(GerarICS(events, "2026-08-25"))
	if !strings.Contains(output, `SUMMARY:A pagar: linha 1\nlinha 2\nlinha 3\nlinha 4 (R$ 1\,00)`) {
		t.Errorf("line breaks not escaped:\n%q", output)
	}
	if strings.Count(output, "\r") != strings.Count(output, "\r\n") {
		t.Errorf("raw CR outside CRLF line endings:\n%q", output)
	}
}

func TestGerarICSEmpty(t *testing.T) {
	output := string(GerarICS(nil, "2026-08-25"))
	if strings.Contains(output, "BEGIN:VEVENT") {
		t.Error("empty calendar must not contain VEVENTs")
	}
	if !strings.HasSuffix(output, "END:VCALENDAR\r\n") {
		t.Error("empty calendar must still end with END:VCALENDAR")
	}
}

func TestGerarICSFoldsLongLines(t *testing.T) {
	events := []IcsEvent{{
		ID: 1, Date: "2026-09-01", Type: TypeSaida,
		Description:  strings.Repeat("descrição longa ", 20),
		AmountCents:  100,
		ProjectName:  "Geral",
		CategoryName: "Diversos",
	}}
	output := string(GerarICS(events, "2026-08-25"))
	var summaryLines []string
	for _, line := range strings.Split(output, "\r\n") {
		if strings.HasPrefix(line, "SUMMARY:") || (strings.HasPrefix(line, " ") && len(summaryLines) > 0 && !strings.Contains(line, ":")) {
			summaryLines = append(summaryLines, line)
		}
	}
	if len(summaryLines) == 0 {
		t.Fatal("SUMMARY not found")
	}
	for _, line := range strings.Split(output, "\r\n") {
		if len([]rune(line)) > 75 {
			t.Errorf("line exceeds 75 units (%d): %q", len([]rune(line)), line)
		}
	}
	continuation := false
	for _, line := range strings.Split(output, "\r\n") {
		if strings.HasPrefix(line, " ") {
			continuation = true
		}
	}
	if !continuation {
		t.Error("folded continuation line (leading space) not found")
	}
}
