// Package date provides a calendar-date type that serialises as yyyy-mm-dd
// in JSON (docs/api/financeiro-rotas.md, Conventions) and scans as a SQL DATE.
package date

import (
	"database/sql/driver"
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

// Layout is the canonical date format: yyyy-mm-dd.
const Layout = "2006-01-02"

// MonthLayout is the canonical month format: yyyy-mm.
const MonthLayout = "2006-01"

// Date is a calendar date without a time-of-day.
type Date struct {
	time.Time
}

// New builds a Date at midnight in time.Local from y-m-d parts.
func New(year int, month time.Month, day int) Date {
	return Date{time.Date(year, month, day, 0, 0, 0, 0, time.Local)}
}

// Parse parses yyyy-mm-dd. Time-of-day is dropped.
func Parse(value string) (Date, error) {
	parsed, err := time.ParseInLocation(Layout, value, time.Local)
	if err != nil {
		return Date{}, fmt.Errorf("data inválida: use o formato aaaa-mm-dd")
	}
	return Date{parsed}, nil
}

// MustParse is Parse for compile-time-known literals in tests.
func MustParse(value string) Date {
	parsed, err := Parse(value)
	if err != nil {
		panic(err)
	}
	return parsed
}

// FromTime truncates t to a calendar date.
func FromTime(t time.Time) Date {
	return Date{time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.Local)}
}

// Today returns the server's current calendar date.
func Today() Date {
	return FromTime(time.Now())
}

// String returns the yyyy-mm-dd representation.
func (d Date) String() string {
	return d.Format(Layout)
}

// Month returns the yyyy-mm representation.
func (d Date) Month() string {
	return d.Format(MonthLayout)
}

// IsZero reports whether d is the zero date.
func (d Date) IsZero() bool {
	return d.Time.IsZero()
}

// AddDays returns the date n days after d.
func (d Date) AddDays(n int) Date {
	return Date{d.AddDate(0, 0, n)}
}

// AddMonths returns the date n months after d. Day overflow follows calendar
// normalisation (Jan 31 + 1 month = Mar 3), matching the JS Date semantics
// the frontend mock relies on.
func (d Date) AddMonths(n int) Date {
	return Date{time.Date(d.Year(), d.Time.Month()+time.Month(n), d.Day(), 0, 0, 0, 0, time.Local)}
}

// MarshalJSON encodes the date as "yyyy-mm-dd".
func (d Date) MarshalJSON() ([]byte, error) {
	return json.Marshal(d.String())
}

// UnmarshalJSON decodes "yyyy-mm-dd".
func (d *Date) UnmarshalJSON(data []byte) error {
	var value string
	if err := json.Unmarshal(data, &value); err != nil {
		return fmt.Errorf("data inválida: use o formato aaaa-mm-dd")
	}
	parsed, err := Parse(value)
	if err != nil {
		return err
	}
	*d = parsed
	return nil
}

// Value implements driver.Valuer, storing the date as a time.Time at midnight.
func (d Date) Value() (driver.Value, error) {
	if d.IsZero() {
		return nil, nil
	}
	return d.Time, nil
}

// Scan implements sql.Scanner for time.Time, string and []byte sources.
func (d *Date) Scan(src any) error {
	switch value := src.(type) {
	case time.Time:
		*d = FromTime(value)
		return nil
	case string:
		parsed, err := Parse(value)
		if err != nil {
			return err
		}
		*d = parsed
		return nil
	case []byte:
		parsed, err := Parse(strings.TrimSpace(string(value)))
		if err != nil {
			return err
		}
		*d = parsed
		return nil
	case nil:
		*d = Date{}
		return nil
	default:
		return fmt.Errorf("não é possível converter %T em data", src)
	}
}
