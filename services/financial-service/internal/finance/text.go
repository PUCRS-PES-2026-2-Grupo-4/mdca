package finance

import (
	"math"
	"strings"

	"golang.org/x/text/unicode/norm"
)

// Normalizar lowercases and strips combining diacritics (U+0300–U+036F) so
// the description search is case- and accent-insensitive — the mock's
// calculos/texto.ts. The em dash and other non-combining characters survive.
func Normalizar(text string) string {
	decomposed := norm.NFD.String(strings.ToLower(text))
	var builder strings.Builder
	builder.Grow(len(decomposed))
	for _, r := range decomposed {
		if r >= 0x300 && r <= 0x36F {
			continue
		}
		builder.WriteRune(r)
	}
	return builder.String()
}

// Slug turns a name into a file-name fragment: normalised, every run of
// characters outside [a-z0-9] collapsed into one "-", no "-" at the ends.
func Slug(text string) string {
	var builder strings.Builder
	dash := false
	for _, r := range Normalizar(text) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			builder.WriteRune(r)
			dash = false
			continue
		}
		if !dash && builder.Len() > 0 {
			builder.WriteByte('-')
			dash = true
		}
	}
	return strings.TrimSuffix(builder.String(), "-")
}

// SearchIn reports whether the trimmed, normalised query matches the
// description (substring, accent- and case-insensitive).
func SearchIn(description, normalizedQuery string) bool {
	if normalizedQuery == "" {
		return true
	}
	return strings.Contains(Normalizar(description), normalizedQuery)
}

// Percent is parte/todo × 100 with one decimal, half-up; 0 when the total is
// zero. It is deliberately not capped at 100 (mock: handlers/paginas.ts).
func Percent(part, total int64) float64 {
	if total == 0 {
		return 0
	}
	value := float64(part) / float64(total) * 1000
	return math.Round(value) / 10
}
