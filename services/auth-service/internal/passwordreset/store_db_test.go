package passwordreset

import (
	"context"
	"errors"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/database"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/migrations"
	"github.com/uptrace/bun"
	"github.com/uptrace/bun/migrate"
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
	err := store.Mutate(ctx, "a@example.com", func(rec *Record) error {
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
	err = store.Mutate(ctx, "a@example.com", func(rec *Record) error {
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
	if err := store.Mutate(ctx, "a@example.com", func(rec *Record) error {
		rec.SendCount = 99
		return boom
	}); !errors.Is(err, boom) {
		t.Fatalf("expected fn error, got %v", err)
	}
	if err := store.Mutate(ctx, "new@example.com", func(*Record) error { return boom }); !errors.Is(err, boom) {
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
			errs <- store.Mutate(context.Background(), "race@example.com", func(rec *Record) error {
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
