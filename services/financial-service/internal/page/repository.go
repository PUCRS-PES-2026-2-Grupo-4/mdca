package page

import (
	"context"

	"github.com/uptrace/bun"
)

// BudgetRow is the budget shape needed by Visão geral computations.
type BudgetRow struct {
	ID        int64  `bun:"id"`
	ProjectID int64  `bun:"project_id"`
	Period    string `bun:"period"`
	Amount    string `bun:"amount"`
}

// Row is a transaction row with joined names for category and account.
type Row struct {
	ID                 int64   `bun:"id"`
	Type               string  `bun:"type"`
	Status             string  `bun:"status"`
	Amount             string  `bun:"amount"`
	Date               string  `bun:"date"`
	CategoryID         int64   `bun:"category_id"`
	CategoryName       string  `bun:"category_name"`
	AccountID          int64   `bun:"account_id"`
	AccountName        string  `bun:"account_name"`
	ProjectID          int64   `bun:"project_id"`
	Description        string  `bun:"description"`
	RecurrenceFreq     *string `bun:"recurrence_frequency"`
	RecurrenceEndMode  *string `bun:"recurrence_end_mode"`
	RecurrenceEndValue *string `bun:"recurrence_end_value"`
}

// Store is the repository interface owned by internal/page.
type Store interface {
	ListActiveTransactions(ctx context.Context) ([]Row, error)
	ListBudgets(ctx context.Context) ([]BudgetRow, error)
}

type Repository struct {
	db *bun.DB
}

func NewRepository(db *bun.DB) Store {
	return &Repository{db: db}
}

func (r *Repository) ListActiveTransactions(ctx context.Context) ([]Row, error) {
	var rows []Row
	err := r.db.NewSelect().
		Table("transactions").
		Column("transactions.id").
		Column("transactions.type").
		Column("transactions.status").
		Column("transactions.amount").
		Column("transactions.date").
		Column("transactions.category_id").
		Column("transactions.account_id").
		ColumnExpr("a.project_id AS project_id").
		Column("transactions.description").
		Column("transactions.recurrence_frequency").
		Column("transactions.recurrence_end_mode").
		Column("transactions.recurrence_end_value").
		ColumnExpr("c.name AS category_name").
		ColumnExpr("a.name AS account_name").
		Join("LEFT JOIN categories c ON c.id = transactions.category_id").
		Join("LEFT JOIN accounts a ON a.id = transactions.account_id").
		Where("transactions.status != ?", "cancelado").
		OrderExpr("transactions.date DESC, transactions.id DESC").
		Scan(ctx, &rows)
	if err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *Repository) ListBudgets(ctx context.Context) ([]BudgetRow, error) {
	var rows []BudgetRow
	err := r.db.NewSelect().
		Table("budgets").
		Column("id", "project_id", "period", "amount").
		OrderExpr("id ASC").
		Scan(ctx, &rows)
	if err != nil {
		return nil, err
	}
	return rows, nil
}
