package transaction

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/driver/pgdriver"
)

var (
	ErrNotFound         = errors.New("lançamento não encontrado")
	ErrInvalidReference = errors.New("conta, categoria, orçamento ou lançamento par não encontrado")
)

// Filter narrows the transaction listing; zero values are ignored.
type Filter struct {
	AccountID  int64
	CategoryID int64
	BudgetID   int64
	Type       string
	Status     string
	From       *time.Time
	To         *time.Time
}

type Store interface {
	List(ctx context.Context, f Filter) ([]Transaction, error)
	Get(ctx context.Context, id int64) (*Transaction, error)
	Create(ctx context.Context, t *Transaction) error
	Update(ctx context.Context, t *Transaction) error
	Delete(ctx context.Context, id int64) error
}

type Repository struct {
	db bun.IDB
}

func NewRepository(db bun.IDB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) List(ctx context.Context, f Filter) ([]Transaction, error) {
	transactions := []Transaction{}
	q := r.db.NewSelect().Model(&transactions).Order("t.date DESC", "t.id DESC")
	if f.AccountID > 0 {
		q = q.Where("t.account_id = ?", f.AccountID)
	}
	if f.CategoryID > 0 {
		q = q.Where("t.category_id = ?", f.CategoryID)
	}
	if f.BudgetID > 0 {
		q = q.Where("t.budget_id = ?", f.BudgetID)
	}
	if f.Type != "" {
		q = q.Where("t.type = ?", f.Type)
	}
	if f.Status != "" {
		q = q.Where("t.status = ?", f.Status)
	}
	if f.From != nil {
		q = q.Where("t.date >= ?", *f.From)
	}
	if f.To != nil {
		q = q.Where("t.date <= ?", *f.To)
	}
	if err := q.Scan(ctx); err != nil {
		return nil, fmt.Errorf("list transactions: %w", err)
	}
	return transactions, nil
}

func (r *Repository) Get(ctx context.Context, id int64) (*Transaction, error) {
	t := new(Transaction)
	if err := r.db.NewSelect().Model(t).Where("t.id = ?", id).Scan(ctx); err != nil {
		return nil, mapError(err)
	}
	return t, nil
}

func (r *Repository) Create(ctx context.Context, t *Transaction) error {
	_, err := r.db.NewInsert().Model(t).Returning("id").Exec(ctx)
	return mapError(err)
}

func (r *Repository) Update(ctx context.Context, t *Transaction) error {
	res, err := r.db.NewUpdate().Model(t).
		Set("account_id = ?", t.AccountID).
		Set("paired_transaction_id = ?", t.PairedTransactionID).
		Set("status = ?", t.Status).
		Set("amount = ?", t.Amount).
		Set("date = ?", t.Date).
		Set("type = ?", t.Type).
		Set("notes = ?", t.Notes).
		Set("category_id = ?", t.CategoryID).
		Set("budget_id = ?", t.BudgetID).
		Set("updated_at = NOW()").
		WherePK().
		Exec(ctx)
	if err != nil {
		return mapError(err)
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *Repository) Delete(ctx context.Context, id int64) error {
	res, err := r.db.NewDelete().Model((*Transaction)(nil)).Where("id = ?", id).Exec(ctx)
	if err != nil {
		return mapError(err)
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

func mapError(err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	var pgErr pgdriver.Error
	if errors.As(err, &pgErr) && pgErr.Field('C') == "23503" { // foreign_key_violation
		return ErrInvalidReference
	}
	return err
}
