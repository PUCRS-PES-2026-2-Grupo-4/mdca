// Package finance holds the pure business calculations shared by the
// financeiro read routes (visão geral, search, pendências, orçamentos, ICS).
//
// All rules port the frontend mock (services/frontend/src/mocks/calculos) so
// the real API reproduces the numbers the screens were designed against.
// Money is handled as integer cents; on the wire it becomes a decimal string
// with two places (docs/api/financeiro-rotas.md, Conventions).
package finance

import (
	"fmt"
	"strconv"
	"strings"
)

// ParseCents converts a decimal string ("1500.50" or "1500") to cents. The
// format mirrors the API's amount pattern: up to 12 integer digits and up to
// 2 decimals, no sign (callers enforce amounts are greater than zero).
func ParseCents(value string) (int64, error) {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return 0, errBadAmount
	}
	parts := strings.Split(trimmed, ".")
	if len(parts) > 2 || parts[0] == "" || len(parts[0]) > 12 {
		return 0, errBadAmount
	}
	for _, digit := range parts[0] {
		if digit < '0' || digit > '9' {
			return 0, errBadAmount
		}
	}
	whole, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil {
		return 0, errBadAmount
	}
	fraction := int64(0)
	if len(parts) == 2 {
		if len(parts[1]) == 0 || len(parts[1]) > 2 {
			return 0, errBadAmount
		}
		padded := parts[1]
		if len(padded) == 1 {
			padded += "0"
		}
		for _, digit := range padded {
			if digit < '0' || digit > '9' {
				return 0, errBadAmount
			}
		}
		fraction, err = strconv.ParseInt(padded, 10, 64)
		if err != nil {
			return 0, errBadAmount
		}
	}
	return whole*100 + fraction, nil
}

var errBadAmount = fmt.Errorf(`amount inválido: use um decimal como "1500.50"`)

// FormatCents renders cents as a two-place decimal string ("-7000.00").
func FormatCents(cents int64) string {
	sign := ""
	absolute := cents
	if cents < 0 {
		sign = "-"
		absolute = -cents
	}
	return fmt.Sprintf("%s%d.%02d", sign, absolute/100, absolute%100)
}

// Reais formats cents as Brazilian reais ("R$ 1.800,00") — used by the ICS
// SUMMARY line, matching the mock's toLocaleString('pt-BR').
func Reais(cents int64) string {
	sign := ""
	absolute := cents
	if cents < 0 {
		sign = "-"
		absolute = -cents
	}
	whole := strconv.FormatInt(absolute/100, 10)
	grouped := groupThousands(whole)
	return fmt.Sprintf("%sR$ %s,%02d", sign, grouped, absolute%100)
}

func groupThousands(digits string) string {
	if len(digits) <= 3 {
		return digits
	}
	var builder strings.Builder
	leading := len(digits) % 3
	if leading > 0 {
		builder.WriteString(digits[:leading])
	}
	for index := leading; index < len(digits); index += 3 {
		if builder.Len() > 0 {
			builder.WriteByte('.')
		}
		builder.WriteString(digits[index : index+3])
	}
	return builder.String()
}
