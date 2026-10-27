package transaction

import (
	"github.com/uptrace/bun"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

type Transaction struct {
	bun.BaseModel `bun:"table:transactions,alias:t" swaggerignore:"true"`

	ID                  int64     `bun:",pk,autoincrement" json:"id"`
	AccountID           int64     `bun:"account_id,notnull" json:"accountId"`
	PairedTransactionID *int64    `bun:"paired_transaction_id" json:"pairedTransactionId,omitempty"`
	Status              string    `bun:"status,notnull" json:"status"`
	Amount              string    `bun:"amount,notnull" json:"amount"`
	Date                date.Date `bun:"date,notnull" json:"date"`
	Type                string    `bun:"type,notnull" json:"type"`
	Notes               string    `bun:"notes" json:"notes,omitempty"`
	CategoryID          int64     `bun:"category_id,notnull" json:"categoryId"`
	BudgetID            *int64    `bun:"budget_id" json:"budgetId,omitempty"`
	Description         string    `bun:"description,notnull" json:"description"`
	// ProjectID comes from the account (accounts.project_id); never written.
	ProjectID           int64   `bun:"project_id,scanonly" json:"projectId"`
	PartnerID           *int64  `bun:"partner_id" json:"partnerId,omitempty"`
	CancelReason        *string `bun:"cancel_reason" json:"cancelReason,omitempty"`
	RecurrenceFrequency *string `bun:"recurrence_frequency" json:"recurrenceFrequency,omitempty"`
	RecurrenceEndMode   *string `bun:"recurrence_end_mode" json:"recurrenceEndMode,omitempty"`
	RecurrenceEndValue  *string `bun:"recurrence_end_value" json:"recurrenceEndValue,omitempty"`
}

// ToRecurrence maps the recurrence fields to finance.Recurrence
func (t *Transaction) ToRecurrence() *finance.Recurrence {
	if t.RecurrenceFrequency == nil || *t.RecurrenceFrequency == "" {
		return nil
	}
	endMode := finance.EndModeNunca
	if t.RecurrenceEndMode != nil {
		endMode = *t.RecurrenceEndMode
	}
	var endValue string
	if t.RecurrenceEndValue != nil {
		endValue = *t.RecurrenceEndValue
	}
	return &finance.Recurrence{
		Frequency: *t.RecurrenceFrequency,
		EndMode:   endMode,
		EndValue:  endValue,
	}
}
