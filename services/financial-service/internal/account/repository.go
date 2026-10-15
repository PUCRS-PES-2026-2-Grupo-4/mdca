package account

import (
	"context"
	"database/sql"
	"errors"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/driver/pgdriver"
)

var (
	ErrNotFound = errors.New("account not found")
	ErrConflict = errors.New("account already exists")
	ErrInUse    = errors.New("account is in use")
	// ErrProjectLocked: the account has transactions or budgets, whose
	// project_id is copied from it, so it can't move to another project.
	ErrProjectLocked = errors.New("account project is locked")
)

type UpdateInput struct {
	ProjectID *int64
	Name      *string
	Number    *string
	Bank      *string
	Agency    *string
}

type Store interface {
	ListByProject(ctx context.Context, projectID int64) ([]Account, error)
	GetByProject(ctx context.Context, projectID, id int64) (Account, error)
	Create(ctx context.Context, account *Account) error
	Update(ctx context.Context, projectID, id int64, input UpdateInput) (Account, error)
	Delete(ctx context.Context, projectID, id int64) error

	ListAll(ctx context.Context) ([]Account, error)
	GetByID(ctx context.Context, id int64) (Account, error)
	UpdateByID(ctx context.Context, id int64, input UpdateInput) (Account, error)
	DeleteByID(ctx context.Context, id int64) error
}

type Repository struct {
	db bun.IDB
}

func NewRepository(db bun.IDB) *Repository {
	return &Repository{db: db}
}

func (repository *Repository) ListByProject(ctx context.Context, projectID int64) ([]Account, error) {
	accounts := []Account{}
	err := repository.db.NewSelect().Model(&accounts).
		Where("a.project_id = ?", projectID).
		Order("a.id ASC").Scan(ctx)
	return accounts, err
}

func (repository *Repository) GetByProject(ctx context.Context, projectID, id int64) (Account, error) {
	account := Account{}
	err := repository.db.NewSelect().Model(&account).
		Where("a.project_id = ?", projectID).
		Where("a.id = ?", id).Scan(ctx)
	return account, mapError(err)
}

func (repository *Repository) Create(ctx context.Context, account *Account) error {
	_, err := repository.db.NewInsert().Model(account).Returning("id").Exec(ctx)
	return mapError(err)
}

func (repository *Repository) Update(ctx context.Context, projectID, id int64, input UpdateInput) (Account, error) {
	query := repository.db.NewUpdate().Model((*Account)(nil)).
		Where("project_id = ?", projectID).
		Where("id = ?", id)
	if input.Name != nil {
		query = query.Set("name = ?", *input.Name)
	}
	if input.Number != nil {
		query = query.Set("number = ?", *input.Number)
	}
	if input.Bank != nil {
		query = query.Set("bank = ?", *input.Bank)
	}
	if input.Agency != nil {
		query = query.Set("agency = ?", *input.Agency)
	}
	result, err := query.Set("updated_at = NOW()").Exec(ctx)
	if err != nil {
		return Account{}, mapError(err)
	}
	if affected, err := result.RowsAffected(); err != nil {
		return Account{}, err
	} else if affected == 0 {
		return Account{}, ErrNotFound
	}
	return repository.GetByProject(ctx, projectID, id)
}

func (repository *Repository) Delete(ctx context.Context, projectID, id int64) error {
	result, err := repository.db.NewDelete().Model((*Account)(nil)).
		Where("project_id = ?", projectID).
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

func (repository *Repository) ListAll(ctx context.Context) ([]Account, error) {
	accounts := []Account{}
	err := repository.db.NewSelect().Model(&accounts).
		Order("a.id ASC").Scan(ctx)
	return accounts, err
}

func (repository *Repository) GetByID(ctx context.Context, id int64) (Account, error) {
	account := Account{}
	err := repository.db.NewSelect().Model(&account).
		Where("a.id = ?", id).Scan(ctx)
	return account, mapError(err)
}

func (repository *Repository) UpdateByID(ctx context.Context, id int64, input UpdateInput) (Account, error) {
	query := repository.db.NewUpdate().Model((*Account)(nil)).
		Where("id = ?", id)
	if input.ProjectID != nil {
		query = query.Set("project_id = ?", *input.ProjectID).
			Where("(project_id = ? OR (NOT EXISTS (SELECT 1 FROM transactions WHERE account_id = ?) AND NOT EXISTS (SELECT 1 FROM budgets WHERE account_id = ?)))",
				*input.ProjectID, id, id)
	}
	if input.Name != nil {
		query = query.Set("name = ?", *input.Name)
	}
	if input.Number != nil {
		query = query.Set("number = ?", *input.Number)
	}
	if input.Bank != nil {
		query = query.Set("bank = ?", *input.Bank)
	}
	if input.Agency != nil {
		query = query.Set("agency = ?", *input.Agency)
	}
	result, err := query.Set("updated_at = NOW()").Exec(ctx)
	if err != nil {
		return Account{}, mapError(err)
	}
	if affected, err := result.RowsAffected(); err != nil {
		return Account{}, err
	} else if affected == 0 {
		if _, err := repository.GetByID(ctx, id); err != nil {
			return Account{}, err
		}
		return Account{}, ErrProjectLocked
	}
	return repository.GetByID(ctx, id)
}

func (repository *Repository) DeleteByID(ctx context.Context, id int64) error {
	result, err := repository.db.NewDelete().Model((*Account)(nil)).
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
		case "23503": // foreign_key_violation
			return ErrInUse
		}
	}
	return err
}
