package partner

import (
	"context"
	"database/sql"
	"errors"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/driver/pgdriver"
)

var (
	ErrNotFound = errors.New("Parceiro não encontrado.")
	ErrConflict = errors.New("Já existe um parceiro com esse nome.")
)

type Store interface {
	List(ctx context.Context) ([]Partner, error)
	Get(ctx context.Context, id int64) (Partner, error)
	Create(ctx context.Context, partner *Partner) error
	Update(ctx context.Context, partner *Partner) error
	Delete(ctx context.Context, id int64) error
}

type Repository struct {
	db bun.IDB
}

func NewRepository(db bun.IDB) *Repository {
	return &Repository{db: db}
}

func (repository *Repository) List(ctx context.Context) ([]Partner, error) {
	partners := []Partner{}
	err := repository.db.NewSelect().Model(&partners).
		Order("p.id ASC").Scan(ctx)
	return partners, err
}

func (repository *Repository) Get(ctx context.Context, id int64) (Partner, error) {
	partner := Partner{}
	err := repository.db.NewSelect().Model(&partner).
		Where("p.id = ?", id).Scan(ctx)
	return partner, mapError(err)
}

func (repository *Repository) Create(ctx context.Context, partner *Partner) error {
	_, err := repository.db.NewInsert().Model(partner).Returning("id").Exec(ctx)
	return mapError(err)
}

func (repository *Repository) Update(ctx context.Context, partner *Partner) error {
	result, err := repository.db.NewUpdate().Model(partner).
		Set("name = ?", partner.Name).
		Set("updated_at = NOW()").
		WherePK().
		Exec(ctx)
	if err != nil {
		return mapError(err)
	}
	if affected, err := result.RowsAffected(); err != nil {
		return err
	} else if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (repository *Repository) Delete(ctx context.Context, id int64) error {
	result, err := repository.db.NewDelete().Model((*Partner)(nil)).
		Where("id = ?", id).Exec(ctx)
	if err != nil {
		return mapError(err)
	}
	if affected, err := result.RowsAffected(); err != nil {
		return err
	} else if affected == 0 {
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
		}
	}
	return err
}
