package user

import (
	"context"
	"database/sql"
	"errors"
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
	// Update writes the whole row except password_hash. Prefer the targeted
	// methods below: a whole-row write from a stale copy undoes concurrent
	// changes (e.g. a ban or a cleared refresh token).
	Update(ctx context.Context, u *User) error
	// StoreRefreshToken sets the refresh token only while the user is still
	// active and the password hash is still passwordHash (the one the caller
	// checked the password against). It reports false when no row matched:
	// the user was deactivated or banned meanwhile, the password changed, or
	// the user is gone. Only refresh_token and updated_at are written.
	StoreRefreshToken(ctx context.Context, id int64, passwordHash, token string) (bool, error)
	// ClearRefreshToken ends the user's session.
	ClearRefreshToken(ctx context.Context, id int64) error
	// RevokeRefreshToken clears the refresh token only while it is still
	// token, so a newer session (a later login) is left untouched. Only
	// refresh_token and updated_at are written.
	RevokeRefreshToken(ctx context.Context, id int64, token string) error
	// SetPassword sets a new password hash and clears the refresh token, for active
	// users only, through db (which may be a transaction). It reports false
	// when no active user with that id exists.
	SetPassword(ctx context.Context, db bun.IDB, id int64, passwordHash string) (bool, error)
	// AddRole appends role unless the user already has it and returns the
	// resulting row, or nil when the user does not exist.
	AddRole(ctx context.Context, id int64, role string) (*User, error)
	// SetStatus changes only the status and returns the resulting row, or nil
	// when the user does not exist.
	SetStatus(ctx context.Context, id int64, status string) (*User, error)
	// ReplacePassword sets a new password hash whatever the user's status (the
	// admin flow; the reset flow uses SetPassword). With endSession the refresh
	// token is cleared too. It returns the resulting row, or nil when the user
	// does not exist. Only password_hash, refresh_token and updated_at are
	// written.
	ReplacePassword(ctx context.Context, id int64, passwordHash string, endSession bool) (*User, error)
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
		ExcludeColumn("password_hash").
		WherePK().
		Exec(ctx)
	return err
}

func (r *repository) StoreRefreshToken(ctx context.Context, id int64, passwordHash, token string) (bool, error) {
	res, err := r.db.NewUpdate().
		Model((*User)(nil)).
		Set("refresh_token = ?", token).
		Set("updated_at = ?", time.Now()).
		Where("id = ?", id).
		Where("password_hash = ?", passwordHash).
		Where("status = ?", StatusActive).
		Exec(ctx)
	return affected(res, err)
}

func (r *repository) ClearRefreshToken(ctx context.Context, id int64) error {
	_, err := r.db.NewUpdate().
		Model((*User)(nil)).
		Set("refresh_token = NULL").
		Set("updated_at = ?", time.Now()).
		Where("id = ?", id).
		Exec(ctx)
	return err
}

func (r *repository) RevokeRefreshToken(ctx context.Context, id int64, token string) error {
	_, err := r.db.NewUpdate().
		Model((*User)(nil)).
		Set("refresh_token = NULL").
		Set("updated_at = ?", time.Now()).
		Where("id = ?", id).
		Where("refresh_token = ?", token).
		Exec(ctx)
	return err
}

func (r *repository) SetPassword(ctx context.Context, db bun.IDB, id int64, passwordHash string) (bool, error) {
	if db == nil {
		db = r.db
	}
	res, err := db.NewUpdate().
		Model((*User)(nil)).
		Set("password_hash = ?", passwordHash).
		Set("refresh_token = NULL").
		Set("updated_at = ?", time.Now()).
		Where("id = ?", id).
		Where("status = ?", "active").
		Exec(ctx)
	return affected(res, err)
}

func (r *repository) AddRole(ctx context.Context, id int64, role string) (*User, error) {
	u := new(User)
	err := r.db.NewUpdate().
		Model(u).
		Set("roles = CASE WHEN ? = ANY(roles) THEN roles ELSE array_append(roles, ?) END", role, role).
		Set("updated_at = ?", time.Now()).
		Where("id = ?", id).
		Returning("*").
		Scan(ctx)
	return scannedUser(u, err)
}

func (r *repository) SetStatus(ctx context.Context, id int64, status string) (*User, error) {
	u := new(User)
	err := r.db.NewUpdate().
		Model(u).
		Set("status = ?", status).
		Set("updated_at = ?", time.Now()).
		Where("id = ?", id).
		Returning("*").
		Scan(ctx)
	return scannedUser(u, err)
}

func (r *repository) ReplacePassword(ctx context.Context, id int64, passwordHash string, endSession bool) (*User, error) {
	u := new(User)
	q := r.db.NewUpdate().
		Model(u).
		Set("password_hash = ?", passwordHash).
		Set("updated_at = ?", time.Now()).
		Where("id = ?", id)
	if endSession {
		q = q.Set("refresh_token = NULL")
	}
	err := q.Returning("*").Scan(ctx)
	return scannedUser(u, err)
}

func affected(res sql.Result, err error) (bool, error) {
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return false, err
	}
	return n > 0, nil
}

func scannedUser(u *User, err error) (*User, error) {
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return u, nil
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
