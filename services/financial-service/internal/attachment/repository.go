package attachment

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/driver/pgdriver"
)

var (
	ErrNotFound      = errors.New("anexo não encontrado")
	ErrOwnerNotFound = errors.New("lançamento ou orçamento não encontrado")
)

type Store interface {
	List(ctx context.Context, owner Owner) ([]Attachment, error)
	Get(ctx context.Context, id int64) (*Attachment, error)
	Create(ctx context.Context, a *Attachment) error
	Delete(ctx context.Context, id int64) error
}

type Repository struct {
	db bun.IDB
}

func NewRepository(db bun.IDB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) List(ctx context.Context, owner Owner) ([]Attachment, error) {
	attachments := []Attachment{}
	err := r.db.NewSelect().Model(&attachments).
		Where("?TableAlias.? = ?", bun.Ident(owner.column()), owner.ID).
		Order("a.created_at", "a.id").
		Scan(ctx)
	if err != nil {
		return nil, fmt.Errorf("list attachments: %w", err)
	}
	return attachments, nil
}

func (r *Repository) Get(ctx context.Context, id int64) (*Attachment, error) {
	a := new(Attachment)
	if err := r.db.NewSelect().Model(a).Where("a.id = ?", id).Scan(ctx); err != nil {
		return nil, mapError(err)
	}
	return a, nil
}

func (r *Repository) Create(ctx context.Context, a *Attachment) error {
	_, err := r.db.NewInsert().Model(a).Returning("id, created_at").Exec(ctx)
	return mapError(err)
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
	if err == nil {
		return nil
	}
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	var pgErr pgdriver.Error
	if errors.As(err, &pgErr) && pgErr.Field('C') == "23503" { // foreign_key_violation
		return ErrOwnerNotFound
	}
	return err
}
