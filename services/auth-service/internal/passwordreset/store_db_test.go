package passwordreset

import (
	"context"
	"errors"
	"fmt"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/auth"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/database"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/migrations"
	"github.com/uptrace/bun"
	"github.com/uptrace/bun/migrate"
	"golang.org/x/crypto/bcrypt"
)

// These tests run the repository against a real Postgres. They are skipped
// unless AUTH_TEST_DATABASE_URL points to a disposable database, e.g.
// postgres://postgres@localhost:5432/authtest?sslmode=disable

func testDB(t *testing.T) *bun.DB {
	t.Helper()
	dsn := os.Getenv("AUTH_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("AUTH_TEST_DATABASE_URL not set")
	}
	db, err := database.Open(dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	ctx := context.Background()
	migrator := migrate.NewMigrator(db, migrations.Migrations)
	if err := migrator.Init(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := migrator.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, "TRUNCATE password_resets"); err != nil {
		t.Fatal(err)
	}
	return db
}

func TestRepositoryMutate(t *testing.T) {
	db := testDB(t)
	store := NewRepository(db)
	ctx := context.Background()
	sent := time.Date(2026, 11, 26, 12, 0, 0, 0, time.UTC)

	// First call: a zero record for a new e-mail, which is then saved.
	err := store.Mutate(ctx, "a@example.com", func(_ bun.IDB, rec *Record) error {
		if rec.Email != "a@example.com" || rec.SendCount != 0 || rec.LastSentAt != nil || rec.UserID != nil {
			t.Errorf("expected a zero record, got %+v", rec)
		}
		id, hash := int64(7), "h"
		rec.UserID, rec.CodeHash = &id, &hash
		rec.SendCount = 1
		rec.LastSentAt = &sent
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}

	// Second call (row exists, the insert does nothing) sees the saved state.
	err = store.Mutate(ctx, "a@example.com", func(_ bun.IDB, rec *Record) error {
		if rec.SendCount != 1 || rec.UserID == nil || *rec.UserID != 7 || rec.CodeHash == nil ||
			rec.LastSentAt == nil || !rec.LastSentAt.Equal(sent) {
			t.Errorf("saved state not read back: %+v", rec)
		}
		rec.CodeHash = nil
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}

	// An error from fn writes nothing, not even the row for a new e-mail.
	boom := errors.New("boom")
	if err := store.Mutate(ctx, "a@example.com", func(_ bun.IDB, rec *Record) error {
		rec.SendCount = 99
		return boom
	}); !errors.Is(err, boom) {
		t.Fatalf("expected fn error, got %v", err)
	}
	if err := store.Mutate(ctx, "new@example.com", func(bun.IDB, *Record) error { return boom }); !errors.Is(err, boom) {
		t.Fatalf("expected fn error, got %v", err)
	}
	var rows []Record
	if err := db.NewSelect().Model(&rows).Order("email").Scan(ctx); err != nil {
		t.Fatal(err)
	}
	if len(rows) != 1 || rows[0].SendCount != 1 || rows[0].CodeHash != nil {
		t.Fatalf("unexpected rows %+v", rows)
	}
}

// Concurrent read-modify-write cycles on one e-mail (including the very first
// one, which races on the INSERT) never lose an update.
func TestRepositoryMutateConcurrent(t *testing.T) {
	db := testDB(t)
	store := NewRepository(db)
	const n = 30
	var wg sync.WaitGroup
	errs := make(chan error, n)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			errs <- store.Mutate(context.Background(), "race@example.com", func(_ bun.IDB, rec *Record) error {
				rec.SendCount++
				return nil
			})
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	var rec Record
	if err := db.NewSelect().Model(&rec).Where("email = ?", "race@example.com").Scan(context.Background()); err != nil {
		t.Fatal(err)
	}
	if rec.SendCount != n {
		t.Fatalf("send_count = %d, want %d (lost updates)", rec.SendCount, n)
	}
}

// The throttle holds against concurrent requests on the real store.
func TestRepositoryThrottleConcurrent(t *testing.T) {
	db := testDB(t)
	f := newFixture(t)
	f.svc.store = NewRepository(db)
	const n = 15
	payloads := make([]string, n)
	for i := range payloads {
		payloads[i] = f.solve()
	}
	var (
		wg sync.WaitGroup
		mu sync.Mutex
		ok int
	)
	for _, p := range payloads {
		wg.Add(1)
		go func(p string) {
			defer wg.Done()
			_, err := f.svc.Request(context.Background(), "ninguem@example.com", p)
			var te *ThrottleError
			if err != nil && !errors.As(err, &te) {
				t.Errorf("unexpected error %v", err)
			}
			if err == nil {
				mu.Lock()
				ok++
				mu.Unlock()
			}
		}(p)
	}
	wg.Wait()
	if ok != 1 {
		t.Fatalf("expected exactly one accepted request, got %d", ok)
	}
}

// dbUser creates an active user whose password is "senha-antiga", removing
// leftovers of earlier runs first.
func dbUser(t *testing.T, db *bun.DB, users user.Repository, email string) *user.User {
	t.Helper()
	ctx := context.Background()
	if _, err := db.NewDelete().Model((*user.User)(nil)).Where("email = ?", email).Exec(ctx); err != nil {
		t.Fatal(err)
	}
	hash, err := bcrypt.GenerateFromPassword([]byte("senha-antiga"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	refresh := "refresh-antigo"
	u := &user.User{Username: email, Email: email, PasswordHash: string(hash), Roles: []string{"finance"}, Status: "active", RefreshToken: &refresh}
	if err := users.Create(ctx, u); err != nil {
		t.Fatal(err)
	}
	return u
}

// issueDBToken stores a pending reset for u and returns its reset token.
func issueDBToken(t *testing.T, f *fixture, u *user.User) string {
	t.Helper()
	jti, err := randomHex(16)
	if err != nil {
		t.Fatal(err)
	}
	if err := f.svc.store.Mutate(context.Background(), normalizeEmail(u.Email), func(_ bun.IDB, rec *Record) error {
		rec.UserID, rec.ResetTokenID = &u.ID, &jti
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	token, err := f.svc.createToken(u.ID, jti, f.clock.Now())
	if err != nil {
		t.Fatal(err)
	}
	return token
}

func reload(t *testing.T, users user.Repository, id int64) *user.User {
	t.Helper()
	u, err := users.GetByID(context.Background(), id)
	if err != nil || u == nil {
		t.Fatalf("user %d: %v %v", id, u, err)
	}
	return u
}

// The new password is written through the reset transaction: when the
// transaction rolls back, so does the password.
func TestDBSetPasswordRollsBackWithReset(t *testing.T) {
	db := testDB(t)
	users := user.NewRepository(db)
	u := dbUser(t, db, users, "rollback@reset-db.test")
	boom := errors.New("boom")
	err := NewRepository(db).Mutate(context.Background(), "rollback@reset-db.test", func(tx bun.IDB, rec *Record) error {
		ok, err := users.SetPassword(context.Background(), tx, u.ID, "new-hash")
		if err != nil || !ok {
			t.Fatalf("SetPassword: %v %v", ok, err)
		}
		return boom
	})
	if !errors.Is(err, boom) {
		t.Fatalf("expected boom, got %v", err)
	}
	if got := reload(t, users, u.ID); got.PasswordHash != u.PasswordHash || got.RefreshToken == nil {
		t.Fatalf("password changed although the transaction rolled back: %+v", got)
	}
}

// A login that checked the old password before the reset committed cannot
// store its session (nor restore the old hash) afterwards.
func TestDBLoginRacingConfirmLoses(t *testing.T) {
	db := testDB(t)
	users := user.NewRepository(db)
	u := dbUser(t, db, users, "race@reset-db.test")
	f := newFixture(t)
	f.svc.store, f.svc.users = NewRepository(db), users
	token := issueDBToken(t, f, u)

	stale, err := users.GetByEmail(context.Background(), u.Email) // login read the row...
	if err != nil {
		t.Fatal(err)
	}
	if err := f.svc.Confirm(context.Background(), token, "nova-senha"); err != nil { // ...reset commits...
		t.Fatal(err)
	}
	stored, err := users.StoreRefreshToken(context.Background(), u.ID, stale.PasswordHash, "refresh-tardio") // ...login writes
	if err != nil || stored {
		t.Fatalf("stale login stored its session: %v %v", stored, err)
	}
	// A whole-row write from the stale copy no longer restores the old hash.
	stale.Status = "active"
	if err := users.Update(context.Background(), stale); err != nil {
		t.Fatal(err)
	}

	got := reload(t, users, u.ID)
	if bcrypt.CompareHashAndPassword([]byte(got.PasswordHash), []byte("nova-senha")) != nil {
		t.Fatal("reset undone")
	}
	var rec Record
	if err := db.NewSelect().Model(&rec).Where("email = ?", "race@reset-db.test").Scan(context.Background()); err != nil {
		t.Fatal(err)
	}
	if rec.ResetTokenID != nil {
		t.Fatal("reset token not consumed")
	}

	svc := auth.NewService(users, testSecret, 900, 86400)
	if _, err := svc.Login(context.Background(), u.Email, "senha-antiga"); err == nil {
		t.Fatal("old password still logs in")
	}
	pair, err := svc.Login(context.Background(), u.Email, "nova-senha")
	if err != nil {
		t.Fatal(err)
	}
	if got := reload(t, users, u.ID); got.RefreshToken == nil || *got.RefreshToken != pair.RefreshToken || got.Status != "active" {
		t.Fatalf("login did not store only its refresh token: %+v", got)
	}
}

// banningUsers bans the user (committed on its own connection) right before
// Confirm's password write, i.e. after Confirm saw an active user.
type banningUsers struct{ user.Repository }

func (b banningUsers) SetPassword(ctx context.Context, db bun.IDB, id int64, hash string) (bool, error) {
	if u, err := b.SetStatus(ctx, id, "banned"); err != nil || u == nil {
		return false, fmt.Errorf("ban: %v %v", u, err)
	}
	return b.Repository.SetPassword(ctx, db, id, hash)
}

func TestDBBanDuringConfirmWins(t *testing.T) {
	db := testDB(t)
	users := user.NewRepository(db)
	u := dbUser(t, db, users, "ban@reset-db.test")
	f := newFixture(t)
	f.svc.store, f.svc.users = NewRepository(db), banningUsers{users}
	token := issueDBToken(t, f, u)

	err := f.svc.Confirm(context.Background(), token, "nova-senha")
	if err == nil || err.Error() != MsgInvalidToken {
		t.Fatalf("expected %q, got %v", MsgInvalidToken, err)
	}
	got := reload(t, users, u.ID)
	if got.Status != "banned" || got.PasswordHash != u.PasswordHash {
		t.Fatalf("ban undone or password changed: %+v", got)
	}
	var rec Record
	if err := db.NewSelect().Model(&rec).Where("email = ?", "ban@reset-db.test").Scan(context.Background()); err != nil {
		t.Fatal(err)
	}
	if rec.ResetTokenID == nil {
		t.Fatal("failed confirm must roll back the reset state")
	}
}

// Role and status changes write only their column.
func TestDBTargetedUserWrites(t *testing.T) {
	db := testDB(t)
	users := user.NewRepository(db)
	u := dbUser(t, db, users, "cols@reset-db.test")
	ctx := context.Background()

	got, err := users.AddRole(ctx, u.ID, "admin")
	if err != nil || got == nil || len(got.Roles) != 2 || !user.HasRole(got.Roles, "admin") {
		t.Fatalf("AddRole: %+v %v", got, err)
	}
	if got, err = users.AddRole(ctx, u.ID, "admin"); err != nil || len(got.Roles) != 2 {
		t.Fatalf("AddRole twice: %+v %v", got, err)
	}
	if got, err = users.SetStatus(ctx, u.ID, "inactive"); err != nil || got == nil || got.Status != "inactive" {
		t.Fatalf("SetStatus: %+v %v", got, err)
	}
	if got.PasswordHash != u.PasswordHash || got.RefreshToken == nil || *got.RefreshToken != "refresh-antigo" {
		t.Fatalf("other columns changed: %+v", got)
	}
	if got, err := users.SetStatus(ctx, -1, "banned"); err != nil || got != nil {
		t.Fatalf("SetStatus on missing user: %+v %v", got, err)
	}
	if got, err := users.AddRole(ctx, -1, "admin"); err != nil || got != nil {
		t.Fatalf("AddRole on missing user: %+v %v", got, err)
	}
	// SetPassword only touches active users.
	if ok, err := users.SetPassword(ctx, nil, u.ID, "x"); err != nil || ok {
		t.Fatalf("SetPassword on inactive user: %v %v", ok, err)
	}
	if err := users.ClearRefreshToken(ctx, u.ID); err != nil {
		t.Fatal(err)
	}
	if got := reload(t, users, u.ID); got.RefreshToken != nil || got.Status != "inactive" {
		t.Fatalf("ClearRefreshToken: %+v", got)
	}
}
