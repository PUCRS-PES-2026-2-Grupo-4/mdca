package transaction

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"

	"github.com/uptrace/bun"
	"github.com/uptrace/bun/driver/pgdriver"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/audit"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/storage"
)

var (
	ErrNotFound         = errors.New("lançamento não encontrado")
	ErrInvalidReference = errors.New("conta, categoria, orçamento ou lançamento par não encontrado")
)

// Filter narrows a transaction listing; empty slices and zero values mean
// "no restriction".
type Filter struct {
	AccountIDs  []int64
	CategoryIDs []int64
	ProjectIDs  []int64
	BudgetIDs   []int64
	Types       []string
	Statuses    []string
	From        *date.Date
	To          *date.Date
	// Limit caps the rows returned by List (0 = no cap).
	Limit int
}

// DetailRow is a transaction joined with the display names the detail DTO
// carries (mock: serializar.ts paraTransactionDetail).
type DetailRow struct {
	Transaction
	CategoryName string  `bun:"category_name"`
	AccountName  string  `bun:"account_name"`
	PartnerName  *string `bun:"partner_name"`
}

type Store interface {
	List(ctx context.Context, f Filter) ([]DetailRow, error)
	Get(ctx context.Context, id int64) (*DetailRow, error)
	GetForUpdate(ctx context.Context, id int64) (*DetailRow, error)
	Create(ctx context.Context, t *Transaction) error
	Update(ctx context.Context, t *Transaction) error
	Delete(ctx context.Context, id int64) error
	ExistsCategory(ctx context.Context, id int64) (bool, error)
	AccountProject(ctx context.Context, id int64) (projectID int64, exists bool, err error)
	ExistsPartner(ctx context.Context, id int64) (bool, error)
	Attachments(ctx context.Context, txIDs []int64) (map[int64][]finance.AttachmentDTO, error)
	ReassignAttachments(ctx context.Context, fromTxID, toTxID int64) error
	ListByProjects(ctx context.Context, projectIDs []int64) ([]finance.TxRow, error)
	Transaction(ctx context.Context, fn func(Store) error) error
	// SetAudit describes the writes that follow for the audit trigger; call
	// it inside Transaction.
	SetAudit(ctx context.Context, a audit.Context) error
}

type Repository struct {
	db   bun.IDB
	urls storage.URLSigner
}

// NewRepository builds the store. urls signs the attachment download links;
// nil leaves every attachment url as "".
func NewRepository(db bun.IDB, urls storage.URLSigner) *Repository {
	return &Repository{db: db, urls: urls}
}

// detailColumns lists every transactions column explicitly so the joined
// queries below can qualify them (categories/accounts/partners all expose an
// `id`).
var detailColumns = []string{
	"transactions.id",
	"transactions.account_id",
	"transactions.paired_transaction_id",
	"transactions.status",
	"transactions.amount",
	"transactions.date",
	"transactions.type",
	"transactions.notes",
	"transactions.category_id",
	"transactions.budget_id",
	"transactions.description",
	"transactions.partner_id",
	"transactions.cancel_reason",
	"transactions.recurrence_frequency",
	"transactions.recurrence_end_mode",
	"transactions.recurrence_end_value",
}

func (r *Repository) selectDetail() *bun.SelectQuery {
	return r.db.NewSelect().
		Table("transactions").
		Column(detailColumns...).
		ColumnExpr("a.project_id AS project_id").
		ColumnExpr("c.name AS category_name").
		ColumnExpr("a.name AS account_name").
		ColumnExpr("p.name AS partner_name").
		Join("JOIN categories c ON c.id = transactions.category_id").
		Join("JOIN accounts a ON a.id = transactions.account_id").
		Join("LEFT JOIN partners p ON p.id = transactions.partner_id")
}

func applyFilter(q *bun.SelectQuery, f Filter) *bun.SelectQuery {
	if len(f.AccountIDs) > 0 {
		q = q.Where("transactions.account_id IN (?)", bun.In(f.AccountIDs))
	}
	if len(f.CategoryIDs) > 0 {
		q = q.Where("transactions.category_id IN (?)", bun.In(f.CategoryIDs))
	}
	if len(f.ProjectIDs) > 0 {
		q = q.Where("a.project_id IN (?)", bun.In(f.ProjectIDs))
	}
	if len(f.BudgetIDs) > 0 {
		q = q.Where("transactions.budget_id IN (?)", bun.In(f.BudgetIDs))
	}
	if len(f.Types) > 0 {
		q = q.Where("transactions.type IN (?)", bun.In(f.Types))
	}
	if len(f.Statuses) > 0 {
		q = q.Where("transactions.status IN (?)", bun.In(f.Statuses))
	}
	if f.From != nil {
		q = q.Where("transactions.date >= ?", *f.From)
	}
	if f.To != nil {
		q = q.Where("transactions.date <= ?", *f.To)
	}
	return q
}

func (r *Repository) List(ctx context.Context, f Filter) ([]DetailRow, error) {
	rows := []DetailRow{}
	q := applyFilter(r.selectDetail(), f).
		OrderExpr("transactions.date DESC, transactions.id DESC")
	if f.Limit > 0 {
		q = q.Limit(f.Limit)
	}
	if err := q.Scan(ctx, &rows); err != nil {
		return nil, fmt.Errorf("list transactions: %w", err)
	}
	return rows, nil
}

func (r *Repository) Get(ctx context.Context, id int64) (*DetailRow, error) {
	row := new(DetailRow)
	if err := r.selectDetail().Where("transactions.id = ?", id).Scan(ctx, row); err != nil {
		return nil, mapError(err)
	}
	return row, nil
}

// GetForUpdate locks the row for the payment transaction. The lock is taken
// by a dedicated statement because FOR UPDATE may not be applied to the
// nullable side of the partners outer join.
func (r *Repository) GetForUpdate(ctx context.Context, id int64) (*DetailRow, error) {
	if _, err := r.db.NewSelect().
		Table("transactions").
		Column("id").
		Where("id = ?", id).
		For("UPDATE").
		Exec(ctx); err != nil {
		return nil, mapError(err)
	}
	return r.Get(ctx, id)
}

func (r *Repository) Create(ctx context.Context, t *Transaction) error {
	_, err := r.db.NewInsert().Model(t).Returning("id").Exec(ctx)
	return mapError(err)
}

func (r *Repository) Update(ctx context.Context, t *Transaction) error {
	res, err := r.db.NewUpdate().Model(t).
		Set("account_id = ?", t.AccountID).
		Set("paired_transaction_id = ?", t.PairedTransactionID).
		Set("status = ?", t.Status).
		Set("amount = ?", t.Amount).
		Set("date = ?", t.Date).
		Set("type = ?", t.Type).
		Set("notes = ?", t.Notes).
		Set("category_id = ?", t.CategoryID).
		Set("budget_id = ?", t.BudgetID).
		Set("description = ?", t.Description).
		Set("partner_id = ?", t.PartnerID).
		Set("cancel_reason = ?", t.CancelReason).
		Set("recurrence_frequency = ?", t.RecurrenceFrequency).
		Set("recurrence_end_mode = ?", t.RecurrenceEndMode).
		Set("recurrence_end_value = ?", t.RecurrenceEndValue).
		Set("updated_at = NOW()").
		WherePK().
		Exec(ctx)
	if err != nil {
		return mapError(err)
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *Repository) Delete(ctx context.Context, id int64) error {
	res, err := r.db.NewDelete().Model((*Transaction)(nil)).Where("id = ?", id).Exec(ctx)
	if err != nil {
		return mapError(err)
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *Repository) ExistsCategory(ctx context.Context, id int64) (bool, error) {
	return r.exists(ctx, "categories", id)
}

// AccountProject returns the project an account belongs to.
func (r *Repository) AccountProject(ctx context.Context, id int64) (int64, bool, error) {
	var projectID int64
	err := r.db.NewRaw("SELECT project_id FROM accounts WHERE id = ?", id).Scan(ctx, &projectID)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, err
	}
	return projectID, true, nil
}

func (r *Repository) ExistsPartner(ctx context.Context, id int64) (bool, error) {
	return r.exists(ctx, "partners", id)
}

func (r *Repository) exists(ctx context.Context, table string, id int64) (bool, error) {
	var exists bool
	query := fmt.Sprintf("SELECT EXISTS (SELECT 1 FROM %s WHERE id = ?)", table)
	if err := r.db.NewRaw(query, id).Scan(ctx, &exists); err != nil {
		return false, err
	}
	return exists, nil
}

// Attachments loads the files of several transactions in one round trip.
// The attachments table is read directly so this package never depends on
// internal/attachment.
func (r *Repository) Attachments(ctx context.Context, txIDs []int64) (map[int64][]finance.AttachmentDTO, error) {
	byTransaction := make(map[int64][]finance.AttachmentDTO, len(txIDs))
	if len(txIDs) == 0 {
		return byTransaction, nil
	}
	rows := []struct {
		TransactionID int64   `bun:"transaction_id"`
		ID            int64   `bun:"id"`
		Name          string  `bun:"name"`
		URL           string  `bun:"url"`
		ObjectKey     *string `bun:"object_key"`
	}{}
	if err := r.db.NewSelect().
		Table("attachments").
		Column("id", "name", "url", "object_key", "transaction_id").
		Where("transaction_id IN (?)", bun.In(txIDs)).
		OrderExpr("id ASC").
		Scan(ctx, &rows); err != nil {
		return nil, fmt.Errorf("list attachments: %w", err)
	}
	for _, row := range rows {
		byTransaction[row.TransactionID] = append(byTransaction[row.TransactionID], finance.AttachmentDTO{
			ID:   row.ID,
			Name: row.Name,
			URL:  r.attachmentURL(ctx, row.ObjectKey, row.Name, row.URL),
		})
	}
	return byTransaction, nil
}

// attachmentURL signs a download link for attachments with a stored file.
// Rows without one (or with storage disabled) keep the url column, as before;
// a signing failure only hides the link.
func (r *Repository) attachmentURL(ctx context.Context, key *string, name, stored string) string {
	if key == nil || r.urls == nil {
		return stored
	}
	url, err := r.urls.DownloadURL(ctx, *key, name)
	if err != nil {
		log.Printf("transaction: %v", err)
		return stored
	}
	return url
}

// ReassignAttachments moves every file of one transaction to another — the
// consume branch of POST /transactions/{id}/payment (mock: handlers/transacoes.ts).
func (r *Repository) ReassignAttachments(ctx context.Context, fromTxID, toTxID int64) error {
	_, err := r.db.NewUpdate().
		Table("attachments").
		Set("transaction_id = ?", toTxID).
		Where("transaction_id = ?", fromTxID).
		Exec(ctx)
	if err != nil {
		return fmt.Errorf("reassign attachments: %w", err)
	}
	return nil
}

func (r *Repository) ListByProjects(ctx context.Context, projectIDs []int64) ([]finance.TxRow, error) {
	if len(projectIDs) == 0 {
		return []finance.TxRow{}, nil
	}
	rows, err := r.List(ctx, Filter{ProjectIDs: projectIDs})
	if err != nil {
		return nil, fmt.Errorf("list transactions by projects: %w", err)
	}
	out := make([]finance.TxRow, len(rows))
	for i, row := range rows {
		out[i] = toTxRow(row.Transaction)
	}
	return out, nil
}

func (r *Repository) Transaction(ctx context.Context, fn func(Store) error) error {
	if _, ok := r.db.(bun.Tx); ok {
		return fn(r)
	}
	return r.db.RunInTx(ctx, nil, func(ctx context.Context, tx bun.Tx) error {
		repo := &Repository{db: tx, urls: r.urls}
		return fn(repo)
	})
}

func (r *Repository) SetAudit(ctx context.Context, a audit.Context) error {
	if err := audit.Apply(ctx, r.db, a); err != nil {
		return fmt.Errorf("set audit context: %w", err)
	}
	return nil
}

func toTxRow(t Transaction) finance.TxRow {
	amtCents, _ := finance.ParseCents(t.Amount)
	var rec *finance.Recurrence
	if t.RecurrenceFrequency != nil && *t.RecurrenceFrequency != "" {
		endMode := finance.EndModeNunca
		if t.RecurrenceEndMode != nil {
			endMode = *t.RecurrenceEndMode
		}
		endVal := ""
		if t.RecurrenceEndValue != nil {
			endVal = *t.RecurrenceEndValue
		}
		rec = &finance.Recurrence{Frequency: *t.RecurrenceFrequency, EndMode: endMode, EndValue: endVal}
	}
	return finance.TxRow{
		ID:          t.ID,
		Type:        t.Type,
		Status:      t.Status,
		AmountCents: amtCents,
		Date:        t.Date.String(),
		CategoryID:  t.CategoryID,
		ProjectID:   t.ProjectID,
		AccountID:   t.AccountID,
		Recurrence:  rec,
	}
}

func mapError(err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	var pgErr pgdriver.Error
	if errors.As(err, &pgErr) && pgErr.Field('C') == "23503" {
		return ErrInvalidReference
	}
	return err
}
