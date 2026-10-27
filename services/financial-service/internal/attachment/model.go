package attachment

import "github.com/uptrace/bun"

type Attachment struct {
	bun.BaseModel `bun:"table:attachments,alias:a"`

	ID            int64  `bun:",pk,autoincrement" json:"id"`
	Name          string `bun:"name,notnull" json:"name"`
	URL           string `bun:"url,notnull" json:"url"`
	BudgetID      *int64 `bun:"budget_id" json:"budgetId,omitempty"`
	TransactionID *int64 `bun:"transaction_id" json:"transactionId,omitempty"`
}
