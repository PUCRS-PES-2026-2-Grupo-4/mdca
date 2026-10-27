package category

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/driver/pgdriver"
)

var (
	ErrNotFound = errors.New("categoria não encontrada")
	ErrConflict = errors.New("já existe uma categoria com esse nome")
	ErrInUse    = errors.New("a categoria está em uso por itens de orçamento ou lançamentos")
)

type Store interface {
	List(ctx context.Context) ([]Category, error)
	Get(ctx context.Context, id int64) (*Category, error)
	Create(ctx context.Context, c *Category) error
	Update(ctx context.Context, c *Category) error
	Delete(ctx context.Context, id int64) error
}

type Repository struct {
	db bun.IDB
}

func NewRepository(db bun.IDB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) List(ctx context.Context) ([]Category, error) {
	categories := []Category{}
	if err := r.db.NewSelect().Model(&categories).Order("c.name ASC").Scan(ctx); err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	return categories, nil
}

func (r *Repository) Get(ctx context.Context, id int64) (*Category, error) {
	c := new(Category)
	if err := r.db.NewSelect().Model(c).Where("c.id = ?", id).Scan(ctx); err != nil {
		return nil, mapError(err)
	}
	return c, nil
}

func (r *Repository) Create(ctx context.Context, c *Category) error {
	_, err := r.db.NewInsert().Model(c).Returning("id").Exec(ctx)
	return mapError(err)
}

func (r *Repository) Update(ctx context.Context, c *Category) error {
	res, err := r.db.NewUpdate().Model(c).
		Set("name = ?", c.Name).
		Set("kind = ?", c.Kind).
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
	res, err := r.db.NewDelete().Model((*Category)(nil)).Where("id = ?", id).Exec(ctx)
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
	if errors.As(err, &pgErr) {
		switch pgErr.Field('C') {
		case "23505": // unique_violation
			return ErrConflict
		case "23503": // foreign_key_violation
			return ErrInUse
		}
	}
	return err
}
