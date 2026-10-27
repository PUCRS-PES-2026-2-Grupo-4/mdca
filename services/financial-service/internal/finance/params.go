package finance

import (
	"fmt"
	"regexp"
	"strings"
)

// Query-parameter parsing helpers. Error messages mirror the mock's
// catalogue (mocks/handlers/parametros.ts) because the frontend surfaces
// them: `<name> inválido: "<value>". Use <expected>.`

var (
	monthPattern = regexp.MustCompile(`^\d{4}-(0[1-9]|1[0-2])$`)
	datePattern  = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)
)

// Lista splits a comma-separated query value; absent/empty → nil (no
// restriction). Spaces are trimmed and empty segments dropped.
func Lista(raw string) []string {
	if raw == "" {
		return nil
	}
	var values []string
	for _, part := range strings.Split(raw, ",") {
		part = strings.TrimSpace(part)
		if part != "" {
			values = append(values, part)
		}
	}
	return values
}

// ValidarEnum checks every value against the allowed set (case-sensitive).
func ValidarEnum(name string, values, allowed []string) error {
	for _, value := range values {
		valid := false
		for _, candidate := range allowed {
			if value == candidate {
				valid = true
				break
			}
		}
		if !valid {
			return fmt.Errorf(`%s inválido: "%s". Use %s.`, name, value, strings.Join(allowed, ", "))
		}
	}
	return nil
}

// ValidarIds checks every value is a positive integer.
func ValidarIds(name string, values []string) error {
	for _, value := range values {
		if !positiveIDPattern.MatchString(value) {
			return fmt.Errorf(`%s inválido: "%s".`, name, value)
		}
	}
	return nil
}

var positiveIDPattern = regexp.MustCompile(`^[1-9]\d*$`)

// ValidarFormato checks a present value against a pattern.
func ValidarFormato(name, value, example string, pattern *regexp.Regexp) error {
	if value == "" {
		return nil
	}
	if !pattern.MatchString(value) {
		return fmt.Errorf(`%s inválido: "%s". Use %s.`, name, value, example)
	}
	return nil
}

// ValidarMes checks a yyyy-mm month value.
func ValidarMes(name, value string) error {
	return ValidarFormato(name, value, "yyyy-mm", monthPattern)
}

// ValidarData checks a yyyy-mm-dd date value (format only — the mock does
// not calendar-check from/to filters).
func ValidarData(name, value string) error {
	return ValidarFormato(name, value, "yyyy-mm-dd", datePattern)
}

// ValidarDataReal checks the format and that the date exists on the calendar
// (used for request bodies such as payment date and transaction date).
func ValidarDataReal(name, value string) error {
	if err := ValidarData(name, value); err != nil {
		return err
	}
	if _, err := parseStrictDay(value); err != nil {
		return fmt.Errorf(`%s inválida. Use yyyy-mm-dd.`, name)
	}
	return nil
}

// IDsFrom converts validated id strings to int64 values.
func IDsFrom(values []string) []int64 {
	ids := make([]int64, 0, len(values))
	for _, value := range values {
		var id int64
		for _, digit := range value {
			id = id*10 + int64(digit-'0')
		}
		ids = append(ids, id)
	}
	return ids
}
