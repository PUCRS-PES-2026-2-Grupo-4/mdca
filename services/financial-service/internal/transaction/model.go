package transaction

import (
	"time"

	"github.com/uptrace/bun"
)

type Transaction struct {
	bun.BaseModel `bun:"table:transactions,alias:t" swaggerignore:"true"`

	ID                  int64     `bun:",pk,autoincrement" json:"id"`
	AccountID           int64     `bun:"account_id,notnull" json:"accountId"`
	PairedTransactionID *int64    `bun:"paired_transaction_id" json:"pairedTransactionId,omitempty"`
	Status              string    `bun:"status,notnull" json:"status"`
	Amount              string    `bun:"amount,notnull" json:"amount"`
	Date                time.Time `bun:"date,notnull" json:"date"`
	Type                string    `bun:"type,notnull" json:"type"`
	Notes               string    `bun:"notes" json:"notes,omitempty"`
	CategoryID          int64     `bun:"category_id,notnull" json:"categoryId"`
	BudgetID            *int64    `bun:"budget_id" json:"budgetId,omitempty"`
}
