package page

import (
	"context"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/uptrace/bun"
)

// PartnerRow is a partner as the Parceiros page needs it.
type PartnerRow struct {
	ID   int64  `bun:"id"`
	Name string `bun:"name"`
}

// PartnerTxRow is a transaction linked to a partner. The project is the
// account's project, as everywhere else in the service.
type PartnerTxRow struct {
	ID             int64   `bun:"id"`
	PartnerID      int64   `bun:"partner_id"`
	Type           string  `bun:"type"`
	Status         string  `bun:"status"`
	Description    string  `bun:"description"`
	Amount         string  `bun:"amount"`
	Date           string  `bun:"date"`
	ProjectID      int64   `bun:"project_id"`
	RecurrenceFreq *string `bun:"recurrence_frequency"`
}

// PartnersStore is the repository interface of the Parceiros page.
type PartnersStore interface {
	// ListPartners returns every partner, id ascending.
	ListPartners(ctx context.Context) ([]PartnerRow, error)
	// ListPartnerTransactions returns the paid entradas that have a partner
	// (the contributions), newest first (date desc, id desc). The handler
	// applies the same rule again, so a store that returns more is safe.
	ListPartnerTransactions(ctx context.Context) ([]PartnerTxRow, error)
}

// NewPartnersRepository builds the PartnersStore over db.
func NewPartnersRepository(db *bun.DB) PartnersStore {
	return &Repository{db: db}
}

func (r *Repository) ListPartners(ctx context.Context) ([]PartnerRow, error) {
	var rows []PartnerRow
	err := r.db.NewSelect().
		Table("partners").
		Column("id", "name").
		OrderExpr("id ASC").
		Scan(ctx, &rows)
	if err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *Repository) ListPartnerTransactions(ctx context.Context) ([]PartnerTxRow, error) {
	var rows []PartnerTxRow
	err := r.db.NewSelect().
		Table("transactions").
		Column("transactions.id").
		Column("transactions.partner_id").
		Column("transactions.type").
		Column("transactions.status").
		Column("transactions.description").
		Column("transactions.amount").
		Column("transactions.date").
		ColumnExpr("a.project_id AS project_id").
		Column("transactions.recurrence_frequency").
		Join("LEFT JOIN accounts a ON a.id = transactions.account_id").
		Where("transactions.partner_id IS NOT NULL").
		Where("transactions.type = ?", finance.TypeEntrada).
		Where("transactions.status = ?", finance.StatusPago).
		OrderExpr("transactions.date DESC, transactions.id DESC").
		Scan(ctx, &rows)
	if err != nil {
		return nil, err
	}
	return rows, nil
}
