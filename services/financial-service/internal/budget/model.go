package budget

import "github.com/uptrace/bun"

type Budget struct {
	bun.BaseModel `bun:"table:budgets,alias:b" swaggerignore:"true"`

	ID        int64  `bun:",pk,autoincrement" json:"id"`
	ProjectID int64  `bun:"project_id,notnull" json:"projectId"`
	AccountID *int64 `bun:"account_id" json:"accountId"`
	Amount    string `bun:"amount,notnull" json:"amount"`
	Period    string `bun:"period,notnull" json:"period"`
}

type Item struct {
	bun.BaseModel `bun:"table:budget_items,alias:bi" swaggerignore:"true"`

	BudgetID   int64  `bun:"budget_id,pk" json:"budgetId"`
	CategoryID int64  `bun:"category_id,pk" json:"categoryId"`
	Notes      string `bun:"notes" json:"notes,omitempty"`
	Amount     string `bun:"amount,notnull" json:"amount"`
}
