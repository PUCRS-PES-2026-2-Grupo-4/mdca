package audit

import (
	"context"
	"fmt"
	"time"

	"github.com/uptrace/bun"
)

// Row is one audit_log entry plus whether its entity is gone now.
type Row struct {
	Seq         int64     `bun:"seq"`
	CreatedAt   time.Time `bun:"created_at"`
	EntityType  string    `bun:"entity_type"`
	EntityID    *string   `bun:"entity_id"`
	Action      string    `bun:"action"`
	ActorID     *int64    `bun:"actor_id"`
	ActorName   *string   `bun:"actor_name"`
	ActorEmail  *string   `bun:"actor_email"`
	Description *string   `bun:"description"`
	Reason      *string   `bun:"reason"`
	Before      []byte    `bun:"before"`
	After       []byte    `bun:"after"`
	// Deleted: the entity's latest entry is an excluido without an after
	// image. A pending item consumed by a payment is gone too, but it was
	// paid, not deleted. With soft delete this becomes "latest after has
	// deleted_at set".
	Deleted bool `bun:"deleted"`
}

// Filter is the SQL part of the search; text search and the action filter
// run in Go (accent folding, totals that ignore the action).
type Filter struct {
	Domain string
	From   string // yyyy-mm-dd, inclusive, on the São Paulo date
	To     string
}

type Store interface {
	Search(ctx context.Context, f Filter) ([]Row, error)
	Refs(ctx context.Context, categoryIDs, accountIDs, partnerIDs []int64) (Refs, error)
}

type Repository struct {
	db bun.IDB
}

func NewRepository(db bun.IDB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) Search(ctx context.Context, f Filter) ([]Row, error) {
	q := r.db.NewSelect().
		TableExpr("audit_log AS a").
		ColumnExpr("a.seq, a.created_at, a.entity_type, a.entity_id, a.action").
		ColumnExpr("a.actor_id, a.actor_name, a.actor_email, a.description, a.reason, a.before, a.after").
		ColumnExpr(`COALESCE((
			SELECT l.after IS NULL AND l.action = 'excluido' FROM audit_log AS l
			WHERE l.domain = a.domain AND l.entity_type = a.entity_type AND l.entity_id = a.entity_id
			ORDER BY l.seq DESC LIMIT 1
		), false) AS deleted`).
		Where("a.domain = ?", f.Domain).
		OrderExpr("a.created_at DESC, a.seq DESC")
	if f.From != "" {
		q = q.Where("(a.created_at AT TIME ZONE 'America/Sao_Paulo')::date >= ?::date", f.From)
	}
	if f.To != "" {
		q = q.Where("(a.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= ?::date", f.To)
	}
	var rows []Row
	if err := q.Scan(ctx, &rows); err != nil {
		return nil, fmt.Errorf("search audit log: %w", err)
	}
	return rows, nil
}

func (r *Repository) Refs(ctx context.Context, categoryIDs, accountIDs, partnerIDs []int64) (Refs, error) {
	refs := Refs{
		Categories: map[int64]string{},
		Accounts:   map[int64]AccountRef{},
		Partners:   map[int64]string{},
	}
	type named struct {
		ID        int64  `bun:"id"`
		Name      string `bun:"name"`
		ProjectID int64  `bun:"project_id"`
	}
	load := func(table string, ids []int64, columns string) ([]named, error) {
		if len(ids) == 0 {
			return nil, nil
		}
		var rows []named
		err := r.db.NewSelect().TableExpr(table).ColumnExpr(columns).
			Where("id IN (?)", bun.In(ids)).Scan(ctx, &rows)
		if err != nil {
			return nil, fmt.Errorf("audit refs %s: %w", table, err)
		}
		return rows, nil
	}

	categories, err := load("categories", categoryIDs, "id, name")
	if err != nil {
		return refs, err
	}
	for _, c := range categories {
		refs.Categories[c.ID] = c.Name
	}
	accounts, err := load("accounts", accountIDs, "id, name, project_id")
	if err != nil {
		return refs, err
	}
	for _, a := range accounts {
		refs.Accounts[a.ID] = AccountRef{Name: a.Name, ProjectID: a.ProjectID}
	}
	partners, err := load("partners", partnerIDs, "id, name")
	if err != nil {
		return refs, err
	}
	for _, p := range partners {
		refs.Partners[p.ID] = p.Name
	}
	return refs, nil
}
