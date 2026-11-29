package user

import (
	"context"
	"os"
	"testing"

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
	if _, err := db.ExecContext(ctx, "TRUNCATE users"); err != nil {
		t.Fatal(err)
	}
	return db
}

func createUser(t *testing.T, repo Repository, token *string) *User {
	t.Helper()
	u := &User{
		Username:     "johndoe",
		Email:        "john@example.com",
		PasswordHash: "hash",
		Roles:        []string{"finance"},
		Status:       StatusActive,
		RefreshToken: token,
	}
	if err := repo.Create(context.Background(), u); err != nil {
		t.Fatal(err)
	}
	return u
}

func reload(t *testing.T, repo Repository, id int64) *User {
	t.Helper()
	u, err := repo.GetByID(context.Background(), id)
	if err != nil || u == nil {
		t.Fatalf("reload %d: %v %v", id, u, err)
	}
	return u
}

func tokenOf(u *User) string {
	if u.RefreshToken == nil {
		return "<nil>"
	}
	return *u.RefreshToken
}

func TestRepositoryStoreRefreshToken(t *testing.T) {
	repo := NewRepository(testDB(t))
	ctx := context.Background()
	u := createUser(t, repo, nil)

	if ok, err := repo.StoreRefreshToken(ctx, u.ID, "hash", "t1"); err != nil || !ok {
		t.Fatalf("expected the token to be stored, got %v %v", ok, err)
	}
	if got := reload(t, repo, u.ID); tokenOf(got) != "t1" || got.Status != StatusActive {
		t.Fatalf("unexpected row %+v", got)
	}

	// A different password hash (changed meanwhile) matches no row.
	if ok, err := repo.StoreRefreshToken(ctx, u.ID, "other-hash", "t2"); err != nil || ok {
		t.Fatalf("expected no row for a changed password, got %v %v", ok, err)
	}

	// A ban committed meanwhile wins: no row matches and the ban stays.
	if _, err := repo.SetStatus(ctx, u.ID, "banned"); err != nil {
		t.Fatal(err)
	}
	if ok, err := repo.StoreRefreshToken(ctx, u.ID, "hash", "t3"); err != nil || ok {
		t.Fatalf("expected no row for a banned user, got %v %v", ok, err)
	}
	if got := reload(t, repo, u.ID); got.Status != "banned" || tokenOf(got) != "t1" {
		t.Fatalf("unexpected row %+v", got)
	}

	if ok, err := repo.StoreRefreshToken(ctx, u.ID+1000, "hash", "t4"); err != nil || ok {
		t.Fatalf("expected no row for an unknown user, got %v %v", ok, err)
	}
}

func TestRepositoryRevokeRefreshToken(t *testing.T) {
	repo := NewRepository(testDB(t))
	ctx := context.Background()
	old := "old-token"
	u := createUser(t, repo, &old)

	// A newer login replaced the token: revoking the old one leaves it.
	if ok, err := repo.StoreRefreshToken(ctx, u.ID, "hash", "new-token"); err != nil || !ok {
		t.Fatalf("store: %v %v", ok, err)
	}
	if err := repo.RevokeRefreshToken(ctx, u.ID, old); err != nil {
		t.Fatal(err)
	}
	if got := reload(t, repo, u.ID); tokenOf(got) != "new-token" {
		t.Fatalf("a newer session must survive the revoke of an old token, got %q", tokenOf(got))
	}

	// The revoke writes only the token: a status and roles change made after
	// the caller's read (a reactivation, a new role) stays.
	if _, err := repo.SetStatus(ctx, u.ID, "inactive"); err != nil {
		t.Fatal(err)
	}
	stale := reload(t, repo, u.ID)
	if _, err := repo.SetStatus(ctx, u.ID, StatusActive); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.AddRole(ctx, u.ID, "management"); err != nil {
		t.Fatal(err)
	}
	if err := repo.RevokeRefreshToken(ctx, stale.ID, *stale.RefreshToken); err != nil {
		t.Fatal(err)
	}
	got := reload(t, repo, u.ID)
	if got.RefreshToken != nil {
		t.Errorf("expected the token to be revoked, got %q", tokenOf(got))
	}
	if got.Status != StatusActive || !HasRole(got.Roles, "management") {
		t.Errorf("the revoke undid a concurrent change: %+v", got)
	}
}

func TestRepositoryClearRefreshToken(t *testing.T) {
	repo := NewRepository(testDB(t))
	ctx := context.Background()
	tok := "t"
	u := createUser(t, repo, &tok)

	if err := repo.ClearRefreshToken(ctx, u.ID); err != nil {
		t.Fatal(err)
	}
	if got := reload(t, repo, u.ID); got.RefreshToken != nil || got.Status != StatusActive {
		t.Fatalf("unexpected row %+v", got)
	}
}

func TestRepositorySetStatusAndAddRoleKeepRefreshToken(t *testing.T) {
	repo := NewRepository(testDB(t))
	ctx := context.Background()
	u := createUser(t, repo, nil)
	// A login lands after the admin's read: the admin's write must keep it.
	if ok, err := repo.StoreRefreshToken(ctx, u.ID, "hash", "fresh"); err != nil || !ok {
		t.Fatalf("store: %v %v", ok, err)
	}

	got, err := repo.SetStatus(ctx, u.ID, "inactive")
	if err != nil || got == nil {
		t.Fatalf("set status: %v %v", got, err)
	}
	if got.Status != "inactive" || tokenOf(got) != "fresh" || got.Email != u.Email {
		t.Errorf("unexpected row returned by SetStatus: %+v", got)
	}

	got, err = repo.AddRole(ctx, u.ID, "admin")
	if err != nil || got == nil {
		t.Fatalf("add role: %v %v", got, err)
	}
	if len(got.Roles) != 2 || !HasRole(got.Roles, "admin") || got.Status != "inactive" || tokenOf(got) != "fresh" {
		t.Errorf("unexpected row returned by AddRole: %+v", got)
	}
	// Adding the same role again does not duplicate it.
	if got, err = repo.AddRole(ctx, u.ID, "admin"); err != nil || len(got.Roles) != 2 {
		t.Errorf("expected no duplicate role, got %+v %v", got, err)
	}
	if stored := reload(t, repo, u.ID); tokenOf(stored) != "fresh" || stored.Status != "inactive" {
		t.Errorf("unexpected stored row %+v", stored)
	}

	if got, err := repo.SetStatus(ctx, u.ID+1000, "banned"); err != nil || got != nil {
		t.Errorf("expected nil for an unknown user, got %+v %v", got, err)
	}
	if got, err := repo.AddRole(ctx, u.ID+1000, "admin"); err != nil || got != nil {
		t.Errorf("expected nil for an unknown user, got %+v %v", got, err)
	}
}
