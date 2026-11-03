package finance

import (
	"strconv"
	"strings"
	"time"

	ics "github.com/arran4/golang-ical"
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
// item, in the order given (the search's group order). The library handles
// RFC 5545 escaping and line folding. An empty result is still a valid
// calendar. Dates are ISO (Y-m-d) and already validated by the store.
func GerarICS(events []IcsEvent, today string) []byte {
	calendar := ics.NewCalendar()
	calendar.SetProductId("-//MDCA//Financeiro//PT-BR")
	calendar.SetCalscale("GREGORIAN")
	calendar.SetMethod(ics.MethodPublish)
	calendar.SetXWRCalName("Pendências financeiras")

	stamp, _ := time.Parse(time.DateOnly, today)
	for _, event := range events {
		summary := "A pagar: " + event.Description + " (" + Reais(event.AmountCents) + ")"
		if event.Type == TypeEntrada {
			summary = "A receber: " + event.Description + " (" + Reais(event.AmountCents) + ")"
		}
		due, _ := time.Parse(time.DateOnly, event.Date)

		vevent := calendar.AddEvent("pendencia-" + strconv.FormatInt(event.ID, 10) + "-" + due.Format("20060102") + "@mdca")
		vevent.SetDtStampTime(stamp)
		vevent.SetAllDayStartAt(due)
		vevent.SetAllDayEndAt(due.AddDate(0, 0, 1))
		vevent.SetSummary(lineBreaksToLF(summary))
		vevent.SetDescription(lineBreaksToLF(event.ProjectName + " · " + event.CategoryName))
		vevent.SetTimeTransparency(ics.TransparencyTransparent)
	}
	return []byte(calendar.Serialize(ics.WithNewLineWindows))
}

// lineBreaksToLF turns CRLF/CR into LF: the library escapes only "\n", and a
// raw CR would break the content line.
func lineBreaksToLF(text string) string {
	return strings.NewReplacer("\r\n", "\n", "\r", "\n").Replace(text)
}
