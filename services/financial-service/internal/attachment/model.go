package attachment

import (
	"time"

	"github.com/uptrace/bun"
)

type Attachment struct {
	bun.BaseModel `bun:"table:attachments,alias:a"`

	ID            int64     `bun:",pk,autoincrement" json:"id"`
	ObjectKey     string    `bun:"object_key,notnull" json:"-"`
	FileName      string    `bun:"file_name,notnull" json:"fileName"`
	ContentType   string    `bun:"content_type,notnull" json:"contentType"`
	Size          int64     `bun:"size_bytes,notnull" json:"size"`
	BudgetID      *int64    `bun:"budget_id" json:"budgetId,omitempty"`
	TransactionID *int64    `bun:"transaction_id" json:"transactionId,omitempty"`
	CreatedAt     time.Time `bun:"created_at,nullzero,notnull,default:current_timestamp" json:"createdAt"`
}

// Owner identifica a entidade dona do anexo: um lançamento ou um orçamento.
type Owner struct {
	Kind OwnerKind
	ID   int64
}

type OwnerKind string

const (
	OwnerTransaction OwnerKind = "transactions"
	OwnerBudget      OwnerKind = "budgets"
)

func (o Owner) column() string {
	if o.Kind == OwnerBudget {
		return "budget_id"
	}
	return "transaction_id"
}

func (o Owner) assign(a *Attachment) {
	id := o.ID
	if o.Kind == OwnerBudget {
		a.BudgetID = &id
	} else {
		a.TransactionID = &id
	}
}
