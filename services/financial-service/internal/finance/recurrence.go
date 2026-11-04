package finance

import (
	"errors"
	"strconv"
	"time"
)

var errNotCount = errors.New("valor não é uma contagem de ocorrências")

const dateLayout = "2006-01-02"

// somaDias returns yyyy-mm-dd plus n days (UTC arithmetic, no DST surprises).
func somaDias(date string, n int) string {
	return parseDay(date).AddDate(0, 0, n).Format(dateLayout)
}

// somaMeses returns yyyy-mm-dd plus n months with calendar normalisation
// (2026-01-31 + 1 month = 2026-03-03), matching the JS Date semantics the
// frontend mock relies on.
func somaMeses(date string, n int) string {
	parsed := parseDay(date)
	return time.Date(parsed.Year(), parsed.Month()+time.Month(n), parsed.Day(), 0, 0, 0, 0, time.UTC).Format(dateLayout)
}

func parseDay(date string) time.Time {
	parsed, err := time.Parse(dateLayout, date)
	if err != nil {
		return time.Time{}
	}
	return parsed
}

// nextOccurrenceDate is the date of the occurrence after the row's own date:
// monthly steps add one month to the row date; weekly/fortnightly step from
// the previous occurrence.
func nextOccurrenceDate(row TxRow, step int) string {
	if row.Recurrence != nil && row.Recurrence.Frequency == FrequencyMensal {
		return somaMeses(row.Date, 1)
	}
	return somaDias(row.Date, step)
}

func stepDays(frequency string) int {
	switch frequency {
	case FrequencySemanal:
		return 7
	case FrequencyQuinzenal:
		return 14
	default:
		return 0
	}
}

// ProximasOcorrencias lists the projected occurrence dates of the row's
// recurrence strictly after `desde` and up to `ate` (both inclusive on the
// upper bound). The row's own date is occurrence 1 and is never included —
// it is already a pending row when inside the window.
//
// End rules: "data" stops after the end date; "ocorrencias" caps the series
// at N occurrences and mirrors the mock's Number(value) behaviour (a
// non-numeric value yields no occurrences).
func ProximasOcorrencias(row TxRow, desde, ate string) []string {
	if row.Recurrence == nil {
		return nil
	}
	limiteData := ate
	if row.Recurrence.EndMode == EndModeData && row.Recurrence.EndValue != "" {
		limiteData = row.Recurrence.EndValue
	}
	limiteOcorrencias := int64(1<<63 - 1) // infinity
	if row.Recurrence.EndMode == EndModeOcorrencias {
		if row.Recurrence.EndValue == "" {
			limiteOcorrencias = int64(1<<63 - 1)
		} else {
			total, err := parsePositive(row.Recurrence.EndValue)
			if err != nil {
				limiteOcorrencias = 0 // Number("abc") → NaN → loop never runs
			} else {
				limiteOcorrencias = total
			}
		}
	}
	var dates []string
	current := row.Date
	for occurrence := int64(2); occurrence <= limiteOcorrencias; occurrence++ {
		if row.Recurrence.Frequency == FrequencyMensal {
			current = somaMeses(row.Date, int(occurrence)-1)
		} else {
			current = somaDias(current, stepDays(row.Recurrence.Frequency))
		}
		if current > ate || current > limiteData {
			break
		}
		if current > desde {
			dates = append(dates, current)
		}
	}
	return dates
}

// NextOccurrence is the state of a pending row after it gets paid: the new
// date and the (possibly decremented) recurrence, or found=false when the
// series ends and the pending item is consumed.
type NextOccurrence struct {
	Date       string
	Recurrence *Recurrence
}

// ProximaOcorrencia advances the row by one recurrence step, based on the
// row's own date (never on the payment date). found=false means consumed.
func ProximaOcorrencia(row TxRow) (NextOccurrence, bool) {
	if row.Recurrence == nil {
		return NextOccurrence{}, false
	}
	date := nextOccurrenceDate(row, stepDays(row.Recurrence.Frequency))
	switch row.Recurrence.EndMode {
	case EndModeData:
		if row.Recurrence.EndValue != "" && date > row.Recurrence.EndValue {
			return NextOccurrence{}, false
		}
		return NextOccurrence{Date: date, Recurrence: row.Recurrence}, true
	case EndModeOcorrencias:
		total, err := parsePositive(row.Recurrence.EndValue)
		if err != nil {
			return NextOccurrence{}, false // Number(value)-1 not >= 1
		}
		remaining := total - 1
		if remaining < 1 {
			return NextOccurrence{}, false
		}
		return NextOccurrence{
			Date: date,
			Recurrence: &Recurrence{
				Frequency: row.Recurrence.Frequency,
				EndMode:   row.Recurrence.EndMode,
				EndValue:  strconv.FormatInt(remaining, 10),
			},
		}, true
	default: // nunca
		return NextOccurrence{Date: date, Recurrence: row.Recurrence}, true
	}
}

func parsePositive(value string) (int64, error) {
	var parsed int64
	for _, digit := range value {
		if digit < '0' || digit > '9' {
			return 0, errNotCount
		}
		parsed = parsed*10 + int64(digit-'0')
	}
	if value == "" || parsed < 1 {
		return 0, errNotCount
	}
	return parsed, nil
}
