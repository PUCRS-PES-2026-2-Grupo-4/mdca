package audit

import (
	"bytes"
	"encoding/json"
	"sort"
	"strconv"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
)

// Change is one field an edit changed (contract 1.7): money as a decimal,
// dates ISO and references by name.
type Change struct {
	Field string  `json:"field"`
	From  *string `json:"from"`
	To    *string `json:"to"`
}

// Refs names what a transaction row points to. The names are the current
// ones: the log stores ids (before/after) and resolves them when read.
type Refs struct {
	Categories map[int64]string
	Accounts   map[int64]AccountRef
	Partners   map[int64]string
	Projects   map[int64]string
}

type AccountRef struct {
	Name      string
	ProjectID int64
}

// snapshot is a row image as the trigger stored it (to_jsonb of the row).
type snapshot map[string]json.RawMessage

func parseSnapshot(raw []byte) snapshot {
	if len(raw) == 0 {
		return nil
	}
	var s snapshot
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if decoder.Decode(&s) != nil {
		return nil
	}
	return s
}

// text renders a JSON value as the contract's string; null, "" and a missing
// key are all nil, so a blank notes field edited to "" is not a change.
func (s snapshot) text(column string) *string {
	raw, ok := s[column]
	if !ok {
		return nil
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	var value any
	if decoder.Decode(&value) != nil {
		return nil
	}
	var out string
	switch v := value.(type) {
	case nil:
		return nil
	case string:
		out = v
	case json.Number:
		out = v.String()
	case bool:
		out = strconv.FormatBool(v)
	default:
		out = string(raw)
	}
	if out == "" {
		return nil
	}
	return &out
}

func (s snapshot) id(column string) (int64, bool) {
	value := s.text(column)
	if value == nil {
		return 0, false
	}
	id, err := strconv.ParseInt(*value, 10, 64)
	return id, err == nil
}

// transactionFields is the contract's field order.
var transactionFields = []struct {
	field  string
	column string
}{
	{"description", "description"},
	{"type", "type"},
	{"status", "status"},
	{"amount", "amount"},
	{"date", "date"},
	{"category", "category_id"},
	{"project", "account_id"},
	{"account", "account_id"},
	{"partner", "partner_id"},
	{"notes", "notes"},
	{"recurrence", "recurrence_frequency"},
}

// TransactionChanges diffs two transaction images into the contract's
// fields. Columns the page does not show (budget, pair, cancel reason,
// recurrence end, timestamps) never become a change.
func TransactionChanges(before, after snapshot, refs Refs) []Change {
	changes := []Change{}
	for _, f := range transactionFields {
		from := transactionValue(before, f.field, f.column, refs)
		to := transactionValue(after, f.field, f.column, refs)
		if equal(from, to) {
			continue
		}
		changes = append(changes, Change{Field: f.field, From: from, To: to})
	}
	return changes
}

func transactionValue(s snapshot, field, column string, refs Refs) *string {
	switch field {
	case "amount":
		value := s.text(column)
		if value == nil {
			return nil
		}
		cents, err := finance.ParseCents(*value)
		if err != nil {
			return value
		}
		formatted := finance.FormatCents(cents)
		return &formatted
	case "category":
		return nameOf(s, column, refs.Categories)
	case "partner":
		return nameOf(s, column, refs.Partners)
	case "account":
		id, ok := s.id(column)
		if !ok {
			return nil
		}
		return named(refs.Accounts[id].Name, id)
	case "project":
		id, ok := s.id(column)
		if !ok {
			return nil
		}
		account, found := refs.Accounts[id]
		if !found {
			return nil
		}
		return named(refs.Projects[account.ProjectID], account.ProjectID)
	default:
		return s.text(column)
	}
}

func nameOf(s snapshot, column string, names map[int64]string) *string {
	id, ok := s.id(column)
	if !ok {
		return nil
	}
	return named(names[id], id)
}

// named falls back to "#id" when the reference is gone or unresolvable, so
// the change is still visible.
func named(name string, id int64) *string {
	if name == "" {
		name = "#" + strconv.FormatInt(id, 10)
	}
	return &name
}

// GenericChanges diffs any row image column by column (gestão entities):
// the field is the column name.
func GenericChanges(before, after snapshot) []Change {
	columns := map[string]bool{}
	for column := range before {
		columns[column] = true
	}
	for column := range after {
		columns[column] = true
	}
	delete(columns, "created_at")
	delete(columns, "updated_at")
	sorted := make([]string, 0, len(columns))
	for column := range columns {
		sorted = append(sorted, column)
	}
	sort.Strings(sorted)

	changes := []Change{}
	for _, column := range sorted {
		from, to := before.text(column), after.text(column)
		if !equal(from, to) {
			changes = append(changes, Change{Field: column, From: from, To: to})
		}
	}
	return changes
}

func equal(a, b *string) bool {
	if a == nil || b == nil {
		return a == b
	}
	return *a == *b
}

// referencedIDs collects what TransactionChanges will need to name.
func referencedIDs(images ...snapshot) (categories, accounts, partners []int64) {
	seen := map[string]map[int64]bool{"c": {}, "a": {}, "p": {}}
	add := func(kind string, s snapshot, column string, out *[]int64) {
		if id, ok := s.id(column); ok && !seen[kind][id] {
			seen[kind][id] = true
			*out = append(*out, id)
		}
	}
	for _, s := range images {
		add("c", s, "category_id", &categories)
		add("a", s, "account_id", &accounts)
		add("p", s, "partner_id", &partners)
	}
	return categories, accounts, partners
}
