package passwordreset

import (
	"context"
	"time"

	"github.com/uptrace/bun"
)

// Record is the password reset state of one normalized e-mail. Rows also
// exist for unknown e-mails so the send throttle covers every address.
type Record struct {
	bun.BaseModel `bun:"table:password_resets,alias:pr"`

	Email         string     `bun:"email,pk"`
	UserID        *int64     `bun:"user_id"`
	CodeHash      *string    `bun:"code_hash"`
	CodeExpiresAt *time.Time `bun:"code_expires_at"`
	Attempts      int        `bun:"attempts,notnull"`
	ResetTokenID  *string    `bun:"reset_token_id"`
	SendCount     int        `bun:"send_count,notnull"`
	LastSentAt    *time.Time `bun:"last_sent_at"`
	CreatedAt     time.Time  `bun:"created_at,nullzero,notnull,default:current_timestamp"`
}

// Store serializes changes to a Record.
type Store interface {
	// Mutate calls fn with the row for email locked against concurrent
	// changes (a zero Record with only Email set when there is none yet) and
	// with the transaction holding the lock. When fn returns nil the row is
	// saved and the transaction commits, together with whatever fn wrote
	// through tx; when it returns an error everything is rolled back and that
	// error is returned.
	Mutate(ctx context.Context, email string, fn func(tx bun.IDB, rec *Record) error) error
}

type repository struct {
	db *bun.DB
}

func NewRepository(db *bun.DB) Store {
	return &repository{db: db}
}

// Mutate uses INSERT ... ON CONFLICT DO NOTHING so the row always exists, then
// SELECT ... FOR UPDATE: concurrent requests for the same e-mail queue up on
// the row lock, which makes the throttle check-and-increment race-free.
func (r *repository) Mutate(ctx context.Context, email string, fn func(tx bun.IDB, rec *Record) error) error {
	return r.db.RunInTx(ctx, nil, func(ctx context.Context, tx bun.Tx) error {
		if _, err := tx.NewInsert().
			Model(&Record{Email: email}).
			On("CONFLICT (email) DO NOTHING").
			Exec(ctx); err != nil {
			return err
		}
		rec := new(Record)
		if err := tx.NewSelect().
			Model(rec).
			Where("pr.email = ?", email).
			For("UPDATE").
			Scan(ctx); err != nil {
			return err
		}
		if err := fn(tx, rec); err != nil {
			return err
		}
		_, err := tx.NewUpdate().Model(rec).WherePK().Exec(ctx)
		return err
	})
}
