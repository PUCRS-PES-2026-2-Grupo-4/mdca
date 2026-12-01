package finance

// Wire DTOs shared by the financeiro read/write handlers. Shapes follow
// docs/api/financeiro-rotas.md and the frontend contract
// (services/frontend/src/api/services/financeiro/contrato.ts): money as
// decimal strings, ids numeric, dates yyyy-mm-dd, Portuguese enums.

// AttachmentDTO is one file entry of a transaction. url is a presigned,
// time-limited download link ("" for rows saved before file storage existed).
type AttachmentDTO struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
	URL  string `json:"url"`
}

// RecurrenceEndDTO is the end rule of a recurrence.
type RecurrenceEndDTO struct {
	Mode  string `json:"mode"`            // nunca | ocorrencias | data
	Value string `json:"value,omitempty"` // count or date; absent for nunca
}

// RecurrenceDTO is the recurrence block of a transaction detail.
type RecurrenceDTO struct {
	Frequency string           `json:"frequency"` // mensal | quinzenal | semanal
	End       RecurrenceEndDTO `json:"end"`
}

// TransactionSummaryDTO is the short row used in lists, the Visão geral
// short lists and the Pendências groups.
type TransactionSummaryDTO struct {
	ID           int64   `json:"id"`
	Description  string  `json:"description"`
	Type         string  `json:"type"`
	Status       string  `json:"status"`
	Amount       string  `json:"amount"`
	Date         string  `json:"date"`
	CategoryID   int64   `json:"categoryId"`
	CategoryName string  `json:"categoryName"`
	ProjectID    int64   `json:"projectId"`
	ProjectName  string  `json:"projectName"`
	AccountID    int64   `json:"accountId"`
	AccountName  string  `json:"accountName"`
	Recurring    bool    `json:"recurring"`
	CancelReason *string `json:"cancelReason"`
}

// TransactionDetailDTO is the summary plus the edit-form fields.
type TransactionDetailDTO struct {
	TransactionSummaryDTO
	PartnerID   *int64          `json:"partnerId"`
	PartnerName *string         `json:"partnerName"`
	Notes       string          `json:"notes"`
	Attachments []AttachmentDTO `json:"attachments"`
	Recurrence  *RecurrenceDTO  `json:"recurrence"`
}

// SearchMetricsDTO are the four Lançamentos cards over the filtered set.
type SearchMetricsDTO struct {
	Income     string `json:"income"`
	Expenses   string `json:"expenses"`
	Balance    string `json:"balance"`
	Receivable string `json:"receivable"` // pending entradas
	Payable    string `json:"payable"`    // pending saídas and planejados
}

// TransactionSearchResponseDTO is GET /transactions/search.
type TransactionSearchResponseDTO struct {
	Transactions []TransactionDetailDTO `json:"transactions"`
	Count        int                    `json:"count"`
	Metrics      SearchMetricsDTO       `json:"metrics"`
}

// PendingGroupDTO is one due-date bucket (key "atrasadas" or yyyy-mm-dd).
type PendingGroupDTO struct {
	Key   string                  `json:"key"`
	Items []TransactionSummaryDTO `json:"items"`
}

// PendingMetricsDTO are the Pendências cards.
type PendingMetricsDTO struct {
	CurrentBalance      string `json:"currentBalance"`
	Receivable          string `json:"receivable"`
	Payable             string `json:"payable"`
	ProjectedBalance30d string `json:"projectedBalance30d"`
}

// MilestoneDTO is one point of the projection chart.
type MilestoneDTO struct {
	Milestone string `json:"milestone"`
	Balance   string `json:"balance"`
}

// PendingSearchResponseDTO is GET /transactions/pending/search.
type PendingSearchResponseDTO struct {
	Today      string            `json:"today"`
	Total      int               `json:"total"`
	Groups     []PendingGroupDTO `json:"groups"`
	Metrics    PendingMetricsDTO `json:"metrics"`
	Projection []MilestoneDTO    `json:"projection"`
}

// PaymentResponseDTO is POST /transactions/{id}/payment: the created paid
// transaction and the updated pending item (null when it was consumed).
type PaymentResponseDTO struct {
	Transaction TransactionDetailDTO  `json:"transaction"`
	Pending     *TransactionDetailDTO `json:"pending"`
}

// BudgetCardDTO is the derived budget card (GET /budgets/search item and
// the POST/PUT responses).
type BudgetCardDTO struct {
	ID          int64  `json:"id"`
	ProjectID   int64  `json:"projectId"`
	ProjectName string `json:"projectName"`
	Period      string `json:"period"`
	Amount      string `json:"amount"`
	Realized    string `json:"realized"`
	Planned     string `json:"planned"`
	Available   string `json:"available"`
	Income      string `json:"income"`
	Expenses    string `json:"expenses"`
	Balance     string `json:"balance"`
	OverLimit   bool   `json:"overLimit"`
}

// BudgetSearchResponseDTO is GET /budgets/search.
type BudgetSearchResponseDTO struct {
	Month   string          `json:"month"`
	Budgets []BudgetCardDTO `json:"budgets"`
}

// BudgetUsageDTO is one Visão geral budget usage line.
type BudgetUsageDTO struct {
	ProjectID   int64   `json:"projectId"`
	ProjectName string  `json:"projectName"`
	Total       string  `json:"total"`
	Spent       string  `json:"spent"`
	Pct         float64 `json:"pct"`
}

// CategoryBreakdownDTO is one Visão geral by-category line.
type CategoryBreakdownDTO struct {
	CategoryID   int64   `json:"categoryId"`
	CategoryName string  `json:"categoryName"`
	Amount       string  `json:"amount"`
	Pct          float64 `json:"pct"`
}

// ProjectResultDTO is one Visão geral by-project line.
type ProjectResultDTO struct {
	ProjectID   int64  `json:"projectId"`
	ProjectName string `json:"projectName"`
	Income      string `json:"income"`
	Expenses    string `json:"expenses"`
	Balance     string `json:"balance"`
	Receivable  string `json:"receivable"`
	Payable     string `json:"payable"`
}

// ProjectTotalsDTO is the Visão geral total-by-project block.
type ProjectTotalsDTO struct {
	Income     string `json:"income"`
	Expenses   string `json:"expenses"`
	Balance    string `json:"balance"`
	Receivable string `json:"receivable"`
	Payable    string `json:"payable"`
}

// VisaoGeralResultDTO is the top-cards block of the Visão geral.
type VisaoGeralResultDTO struct {
	Income              string `json:"income"`
	Expenses            string `json:"expenses"`
	Balance             string `json:"balance"`
	Receivable          string `json:"receivable"` // pending entradas of the month
	Payable             string `json:"payable"`    // pending saídas and planejados of the month
	ProjectedBalance30d string `json:"projectedBalance30d"`
}

// VisaoGeralResponseDTO is GET /pages/visao-geral.
type VisaoGeralResponseDTO struct {
	Month                string                  `json:"month"`
	Result               VisaoGeralResultDTO     `json:"result"`
	LatestTransactions   []TransactionSummaryDTO `json:"latestTransactions"`
	ActiveRecurringCount int                     `json:"activeRecurringCount"`
	UpcomingDue          []TransactionSummaryDTO `json:"upcomingDue"`
	BudgetUsage          []BudgetUsageDTO        `json:"budgetUsage"`
	ExpensesByCategory   []CategoryBreakdownDTO  `json:"expensesByCategory"`
	IncomeByCategory     []CategoryBreakdownDTO  `json:"incomeByCategory"`
	ByProject            []ProjectResultDTO      `json:"byProject"`
	TotalByProject       ProjectTotalsDTO        `json:"totalByProject"`
}

// CategoryLookupDTO is GET /categories item — kind feeds the filter menus.
type CategoryLookupDTO struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
	Kind string `json:"kind"` // receita | despesa
}

// LookupDTO is the {id, name} item of /partners and /projects.
type LookupDTO struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}

// AccountLookupDTO is the item of /accounts: the lookup plus the account's
// project, so the transaction form offers only that project's accounts.
type AccountLookupDTO struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	ProjectID int64  `json:"projectId"`
}

// TodayResponseDTO is GET /today — the server clock for the frontend.
type TodayResponseDTO struct {
	Today string `json:"today"`
}

// ErrorResponse is the {"error": "..."} envelope every handler answers
// failures with.
type ErrorResponse struct {
	Error string `json:"error"`
}

// TransactionInputDTO documents the TransactionInput body of
// POST /transactions and PUT /transactions/{id} (contract 2.1). The handler
// validates the raw JSON field by field; this type is for Swagger only.
type TransactionInputDTO struct {
	Description         string         `json:"description" example:"Conta de luz"`
	Type                string         `json:"type" enums:"entrada,saida,planejado"`
	Status              string         `json:"status" enums:"pago,pendente"`
	Amount              string         `json:"amount" example:"1500.50"`
	Date                string         `json:"date" example:"2026-11-04"`
	CategoryID          int64          `json:"categoryId"`
	ProjectID           int64          `json:"projectId"`
	AccountID           int64          `json:"accountId"`
	PartnerID           *int64         `json:"partnerId"`
	Notes               string         `json:"notes"`
	Recurrence          *RecurrenceDTO `json:"recurrence"`
	BudgetID            *int64         `json:"budgetId"`
	PairedTransactionID *int64         `json:"pairedTransactionId"`
}

// CancellationInputDTO is the body of POST /transactions/{id}/cancellation.
type CancellationInputDTO struct {
	Reason string `json:"reason" example:"Lançado em duplicidade"`
}

// PaymentInputDTO is the optional body of POST /transactions/{id}/payment;
// without date the payment is recorded today.
type PaymentInputDTO struct {
	Date string `json:"date" example:"2026-11-04"`
}
