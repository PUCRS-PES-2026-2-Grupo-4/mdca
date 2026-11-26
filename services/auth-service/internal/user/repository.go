package user

import (
	"context"
	"database/sql"
	"time"

	"github.com/uptrace/bun"
)

type Repository interface {
	GetByID(ctx context.Context, id int64) (*User, error)
	GetByEmail(ctx context.Context, email string) (*User, error)
	// GetByEmailInsensitive matches the e-mail ignoring case. When more than
	// one account matches, the exact match wins, then the oldest account.
	GetByEmailInsensitive(ctx context.Context, email string) (*User, error)
	GetByUsernameOrEmail(ctx context.Context, username, email string) (*User, error)
	Create(ctx context.Context, u *User) error
	Update(ctx context.Context, u *User) error
	ListAll(ctx context.Context, limit, offset int) ([]User, error)
	CountAll(ctx context.Context) (int, error)
}

type repository struct {
	db *bun.DB
}

func NewRepository(db *bun.DB) Repository {
	return &repository{db: db}
}

func (r *repository) GetByID(ctx context.Context, id int64) (*User, error) {
	u := new(User)
	err := r.db.NewSelect().Model(u).Where("u.id = ?", id).Scan(ctx)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *repository) GetByEmail(ctx context.Context, email string) (*User, error) {
	u := new(User)
	err := r.db.NewSelect().Model(u).Where("u.email = ?", email).Scan(ctx)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *repository) GetByEmailInsensitive(ctx context.Context, email string) (*User, error) {
	u := new(User)
	err := r.db.NewSelect().
		Model(u).
		Where("lower(u.email) = lower(?)", email).
		OrderExpr("(u.email = ?) DESC, u.id ASC", email).
		Limit(1).
		Scan(ctx)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *repository) GetByUsernameOrEmail(ctx context.Context, username, email string) (*User, error) {
	u := new(User)
	err := r.db.NewSelect().
		Model(u).
		Where("u.username = ? OR u.email = ?", username, email).
		Scan(ctx)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (r *repository) Create(ctx context.Context, u *User) error {
	_, err := r.db.NewInsert().Model(u).Returning("id").Exec(ctx)
	return err
}

func (r *repository) Update(ctx context.Context, u *User) error {
	u.UpdatedAt = time.Now()
	_, err := r.db.NewUpdate().
		Model(u).
		WherePK().
		Exec(ctx)
	return err
}

func (r *repository) ListAll(ctx context.Context, limit, offset int) ([]User, error) {
	var users []User
	err := r.db.NewSelect().
		Model(&users).
		Order("u.id ASC").
		Limit(limit).
		Offset(offset).
		Scan(ctx)
	if err != nil {
		return nil, err
	}
	return users, nil
}

func (r *repository) CountAll(ctx context.Context) (int, error) {
	count, err := r.db.NewSelect().Model((*User)(nil)).Count(ctx)
	return count, err
}
