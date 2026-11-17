package attachment

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/uptrace/bun"
)

// ErrNotFound is the shared 404 for an attachment that does not exist or does
// not belong to the transaction in the path (message pinned by the frontend
// mock: services/frontend/src/mocks/handlers/anexos.ts).
var ErrNotFound = errors.New("Anexo não encontrado.")

type Store interface {
	ExistsTransaction(ctx context.Context, txID int64) (bool, error)
	Create(ctx context.Context, att *Attachment) error
	Get(ctx context.Context, id int64) (*Attachment, error)
	Delete(ctx context.Context, id int64) error
}

type Repository struct {
	db bun.IDB
}

func NewRepository(db bun.IDB) *Repository {
	return &Repository{db: db}
}

// ExistsTransaction checks the transactions table directly so this package
// never depends on internal/transaction.
func (r *Repository) ExistsTransaction(ctx context.Context, txID int64) (bool, error) {
	var exists bool
	if err := r.db.NewSelect().
		ColumnExpr("EXISTS (SELECT 1 FROM transactions WHERE id = ?)", txID).
		Scan(ctx, &exists); err != nil {
		return false, fmt.Errorf("exists transaction: %w", err)
	}
	return exists, nil
}

func (r *Repository) Create(ctx context.Context, att *Attachment) error {
	_, err := r.db.NewInsert().Model(att).Returning("id").Exec(ctx)
	return mapError(err)
}

func (r *Repository) Get(ctx context.Context, id int64) (*Attachment, error) {
	a := new(Attachment)
	if err := r.db.NewSelect().Model(a).Where("a.id = ?", id).Scan(ctx); err != nil {
		return nil, mapError(err)
	}
	return a, nil
}

func (r *Repository) Delete(ctx context.Context, id int64) error {
	res, err := r.db.NewDelete().Model((*Attachment)(nil)).Where("id = ?", id).Exec(ctx)
	if err != nil {
		return mapError(err)
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

func mapError(err error) error {
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	return err
}
