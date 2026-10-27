package partner

import (
	"context"
	"errors"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/driver/pgdriver"
)

var ErrConflict = errors.New("Já existe um parceiro com esse nome.")

type Store interface {
	List(ctx context.Context) ([]Partner, error)
	Create(ctx context.Context, partner *Partner) error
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

func (repository *Repository) Create(ctx context.Context, partner *Partner) error {
	_, err := repository.db.NewInsert().Model(partner).Returning("id").Exec(ctx)
	return mapError(err)
}

func mapError(err error) error {
	if err == nil {
		return nil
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
