package budget

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/driver/pgdriver"
)

var (
	ErrNotFound         = errors.New("orçamento não encontrado")
	ErrConflict         = errors.New("já existe um orçamento para esse projeto nesse período")
	ErrItemNotFound     = errors.New("item de orçamento não encontrado")
	ErrItemConflict     = errors.New("já existe um item para essa categoria neste orçamento")
	ErrInvalidReference = errors.New("orçamento, conta ou categoria não encontrado")
)

// Writes return these columns so the response carries the values as stored by
// Postgres: NUMERIC(14, 2) normalises "7500" to "7500.00". The lists are explicit
// instead of "*" because the models omit created_at/updated_at.
const (
	budgetColumns = "id, project_id, account_id, amount, period"
	itemColumns   = "budget_id, category_id, notes, amount"
)

// Filter narrows the budget listing; zero values are ignored. The plural
// fields carry the comma-separated filters of GET /budgets/search.
type Filter struct {
	ProjectID  int64
	AccountID  int64
	Period     string
	ProjectIDs []int64
	Periods    []string
}

type Store interface {
	List(ctx context.Context, f Filter) ([]Budget, error)
	Get(ctx context.Context, id int64) (*Budget, error)
	Create(ctx context.Context, b *Budget) error
	Update(ctx context.Context, b *Budget) error
	Delete(ctx context.Context, id int64) error

	ListItems(ctx context.Context, budgetID int64) ([]Item, error)
	GetItem(ctx context.Context, budgetID, categoryID int64) (*Item, error)
	CreateItem(ctx context.Context, i *Item) error
	UpdateItem(ctx context.Context, i *Item) error
	DeleteItem(ctx context.Context, budgetID, categoryID int64) error
}

type Repository struct {
	db bun.IDB
}

func NewRepository(db bun.IDB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) List(ctx context.Context, f Filter) ([]Budget, error) {
	budgets := []Budget{}
	q := r.db.NewSelect().Model(&budgets).Order("b.id ASC")
	if f.ProjectID > 0 {
		q = q.Where("b.project_id = ?", f.ProjectID)
	}
	if len(f.ProjectIDs) > 0 {
		q = q.Where("b.project_id IN (?)", bun.In(f.ProjectIDs))
	}
	if f.AccountID > 0 {
		q = q.Where("b.account_id = ?", f.AccountID)
	}
	if f.Period != "" {
		q = q.Where("b.period = ?", f.Period)
	}
	if len(f.Periods) > 0 {
		q = q.Where("b.period IN (?)", bun.In(f.Periods))
	}
	if err := q.Scan(ctx); err != nil {
		return nil, fmt.Errorf("list budgets: %w", err)
	}
	return budgets, nil
}

func (r *Repository) Get(ctx context.Context, id int64) (*Budget, error) {
	b := new(Budget)
	if err := r.db.NewSelect().Model(b).Where("b.id = ?", id).Scan(ctx); err != nil {
		return nil, mapError(err)
	}
	return b, nil
}

func (r *Repository) Create(ctx context.Context, b *Budget) error {
	_, err := r.db.NewInsert().Model(b).Returning(budgetColumns).Exec(ctx)
	return mapError(err)
}

func (r *Repository) Update(ctx context.Context, b *Budget) error {
	res, err := r.db.NewUpdate().Model(b).
		Set("project_id = ?", b.ProjectID).
		Set("account_id = ?", b.AccountID).
		Set("amount = ?", b.Amount).
		Set("period = ?", b.Period).
		Set("updated_at = NOW()").
		WherePK().
		Returning(budgetColumns).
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
	res, err := r.db.NewDelete().Model((*Budget)(nil)).Where("id = ?", id).Exec(ctx)
	if err != nil {
		return mapError(err)
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *Repository) ListItems(ctx context.Context, budgetID int64) ([]Item, error) {
	items := []Item{}
	err := r.db.NewSelect().Model(&items).
		Where("bi.budget_id = ?", budgetID).
		Order("bi.category_id ASC").Scan(ctx)
	if err != nil {
		return nil, fmt.Errorf("list budget items: %w", err)
	}
	return items, nil
}

func (r *Repository) GetItem(ctx context.Context, budgetID, categoryID int64) (*Item, error) {
	i := new(Item)
	err := r.db.NewSelect().Model(i).
		Where("bi.budget_id = ?", budgetID).
		Where("bi.category_id = ?", categoryID).Scan(ctx)
	if err != nil {
		return nil, mapItemError(err)
	}
	return i, nil
}

func (r *Repository) CreateItem(ctx context.Context, i *Item) error {
	_, err := r.db.NewInsert().Model(i).Returning(itemColumns).Exec(ctx)
	return mapItemError(err)
}

// UpdateItem does not touch updated_at: budget_items has no timestamp columns.
func (r *Repository) UpdateItem(ctx context.Context, i *Item) error {
	res, err := r.db.NewUpdate().Model(i).
		Set("amount = ?", i.Amount).
		Set("notes = ?", i.Notes).
		WherePK().
		Returning(itemColumns).
		Exec(ctx)
	if err != nil {
		return mapItemError(err)
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrItemNotFound
	}
	return nil
}

func (r *Repository) DeleteItem(ctx context.Context, budgetID, categoryID int64) error {
	res, err := r.db.NewDelete().Model((*Item)(nil)).
		Where("budget_id = ?", budgetID).
		Where("category_id = ?", categoryID).Exec(ctx)
	if err != nil {
		return mapItemError(err)
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrItemNotFound
	}
	return nil
}

func mapError(err error) error {
	return mapDomainError(err, ErrNotFound, ErrConflict)
}

func mapItemError(err error) error {
	return mapDomainError(err, ErrItemNotFound, ErrItemConflict)
}

func mapDomainError(err, notFound, conflict error) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, sql.ErrNoRows) {
		return notFound
	}
	var pgErr pgdriver.Error
	if errors.As(err, &pgErr) {
		switch pgErr.Field('C') {
		case "23505": // unique_violation
			return conflict
		case "23503": // foreign_key_violation
			return ErrInvalidReference
		}
	}
	return err
}
