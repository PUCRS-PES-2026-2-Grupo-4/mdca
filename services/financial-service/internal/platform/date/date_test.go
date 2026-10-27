package date

import (
	"encoding/json"
	"testing"
	"time"
)

func TestParseAndString(t *testing.T) {
	d, err := Parse("2026-08-25")
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	if got := d.String(); got != "2026-08-25" {
		t.Errorf("String() = %q", got)
	}
	if got := d.Month(); got != "2026-08" {
		t.Errorf("Month() = %q", got)
	}
}

func TestParseRejectsInvalid(t *testing.T) {
	for _, value := range []string{"", "2026-13-01", "2026-02-30", "25/08/2026", "2026-08-25T00:00:00Z", "agosto"} {
		if _, err := Parse(value); err == nil {
			t.Errorf("Parse(%q) succeeded, want error", value)
		}
	}
}

func TestJSONRoundTrip(t *testing.T) {
	raw, err := json.Marshal(MustParse("2026-08-25"))
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	if string(raw) != `"2026-08-25"` {
		t.Errorf("Marshal = %s", raw)
	}
	var d Date
	if err := json.Unmarshal([]byte(`"2026-08-25"`), &d); err != nil {
		t.Fatalf("Unmarshal: %v", err)
	}
	if d.String() != "2026-08-25" {
		t.Errorf("round trip = %q", d.String())
	}
	if err := json.Unmarshal([]byte(`"25/08/2026"`), &d); err == nil {
		t.Error("Unmarshal of invalid date succeeded")
	}
}

func TestScanAndValue(t *testing.T) {
	var d Date
	if err := d.Scan(time.Date(2026, 8, 25, 12, 30, 0, 0, time.UTC)); err != nil {
		t.Fatalf("Scan time.Time: %v", err)
	}
	if d.String() != "2026-08-25" {
		t.Errorf("Scan time.Time = %q", d.String())
	}
	if err := d.Scan("2026-01-02"); err != nil {
		t.Fatalf("Scan string: %v", err)
	}
	if err := d.Scan([]byte("2026-01-03")); err != nil {
		t.Fatalf("Scan bytes: %v", err)
	}
	if d.String() != "2026-01-03" {
		t.Errorf("Scan bytes = %q", d.String())
	}
	value, err := d.Value()
	if err != nil {
		t.Fatalf("Value: %v", err)
	}
	if _, ok := value.(time.Time); !ok {
		t.Errorf("Value type = %T", value)
	}
}

func TestAddDaysAndMonths(t *testing.T) {
	cases := []struct {
		start  string
		days   int
		months int
		want   string
	}{
		{"2026-08-25", 7, 0, "2026-09-01"},
		{"2026-08-25", 0, 1, "2026-09-25"},
		{"2026-01-31", 0, 1, "2026-03-03"}, // JS month-overflow parity
		{"2026-08-05", 0, 1, "2026-09-05"},
		{"2026-12-31", 1, 0, "2027-01-01"},
	}
	for _, testCase := range cases {
		got := MustParse(testCase.start)
		if testCase.days != 0 {
			got = got.AddDays(testCase.days)
		}
		if testCase.months != 0 {
			got = got.AddMonths(testCase.months)
		}
		if got.String() != testCase.want {
			t.Errorf("%s (+%dd, +%dm) = %s, want %s", testCase.start, testCase.days, testCase.months, got, testCase.want)
		}
	}
}

func TestToday(t *testing.T) {
	today := Today()
	if today.IsZero() || len(today.String()) != 10 {
		t.Errorf("Today() = %q", today.String())
	}
}
