package finance

import (
	"strconv"
	"strings"
)

// IcsEvent is a pending row decorated for the .ics export
// (docs/api/financeiro-rotas.md §2.4).
type IcsEvent struct {
	ID           int64
	Date         string
	Type         string
	Description  string
	AmountCents  int64
	ProjectName  string
	CategoryName string
}

// GerarICS builds the Pendências calendar: one all-day VEVENT per pending
// item, in the order given (the search's group order), RFC 5545 escaping and
// 75-unit line folding. An empty result is still a valid calendar.
func GerarICS(events []IcsEvent, today string) []byte {
	stamp := compactDate(today) + "T000000Z"
	lines := []string{
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//MDCA//Financeiro//PT-BR",
		"CALSCALE:GREGORIAN",
		"METHOD:PUBLISH",
		"X-WR-CALNAME:Pendências financeiras",
	}
	for _, event := range events {
		summary := "A pagar: " + event.Description + " (" + Reais(event.AmountCents) + ")"
		if event.Type == TypeEntrada {
			summary = "A receber: " + event.Description + " (" + Reais(event.AmountCents) + ")"
		}
		description := event.ProjectName + " · " + event.CategoryName
		lines = append(lines,
			"BEGIN:VEVENT",
			"UID:pendencia-"+strconv.FormatInt(event.ID, 10)+"-"+compactDate(event.Date)+"@mdca",
			"DTSTAMP:"+stamp,
			"DTSTART;VALUE=DATE:"+compactDate(event.Date),
			"DTEND;VALUE=DATE:"+compactDate(somaDias(event.Date, 1)),
			"SUMMARY:"+escapeICS(summary),
			"DESCRIPTION:"+escapeICS(description),
			"TRANSP:TRANSPARENT",
			"END:VEVENT",
		)
	}
	lines = append(lines, "END:VCALENDAR")

	var builder strings.Builder
	for _, line := range lines {
		builder.WriteString(foldLine(line))
		builder.WriteString("\r\n")
	}
	return []byte(builder.String())
}

// escapeICS applies RFC 5545 §3.3.11 escaping: backslash, semicolon, comma,
// then line breaks. The em dash and the middle dot survive untouched.
func escapeICS(value string) string {
	replacer := strings.NewReplacer(
		"\r\n", `\n`,
		"\n", `\n`,
		"\r", `\n`,
		`\`, `\\`,
		";", `\;`,
		",", `\,`,
	)
	// Backslashes must be escaped first; strings.NewReplacer replaces each
	// occurrence in a single pass, so order here does not double-escape.
	return replacer.Replace(value)
}

// foldLine folds a content line at 75 UTF-16-ish units (runes, BMP-safe for
// pt-BR) with continuation lines starting with a space (RFC 5545 §3.1).
func foldLine(line string) string {
	runes := []rune(line)
	var folded []string
	for {
		if len(runes) <= 75 {
			folded = append(folded, string(runes))
			return strings.Join(folded, "\r\n")
		}
		folded = append(folded, string(runes[:75]))
		runes = append([]rune{' '}, runes[75:]...)
	}
}

func compactDate(date string) string {
	return strings.ReplaceAll(date, "-", "")
}
