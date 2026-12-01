package page

import (
	"net/http"
	"sort"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
	"github.com/gin-gonic/gin"
)

// contributionMonths is how many months contributionsByMonth covers,
// ending at the current month.
const contributionMonths = 6

// The partners table only has the name (POST /partners takes only the name),
// so the contact fields are answered as the mock answers a partner created
// through POST /partners.
const (
	defaultPartnerType = "Outro"
	defaultPartnerText = ""
)

// PartnerContributionDTO is one contribution in a partner's history.
type PartnerContributionDTO struct {
	ID          int64  `json:"id" example:"90"`
	Description string `json:"description" example:"Doação mensal — Parceiro A"`
	Amount      string `json:"amount" example:"15000.00"`
	Date        string `json:"date" example:"2026-08-20"`
}

// MonthlyContributionDTO is the paid total of one month.
type MonthlyContributionDTO struct {
	Month  string `json:"month" example:"2026-08"`
	Amount string `json:"amount" example:"15000.00"`
}

// PartnerPageItemDTO is a partner with the totals the Parceiros screen shows
// (docs/api/financeiro-rotas.md §1.6). Every number comes from the paid
// entradas linked to the partner.
type PartnerPageItemDTO struct {
	ID                   int64                    `json:"id" example:"1"`
	Name                 string                   `json:"name" example:"Parceiro A"`
	Type                 string                   `json:"type" example:"Outro"`
	Email                string                   `json:"email"`
	Phone                string                   `json:"phone"`
	Recurring            bool                     `json:"recurring"`
	Total                string                   `json:"total" example:"15000.00"`
	Contributions        int                      `json:"contributions" example:"1"`
	LastContribution     *string                  `json:"lastContribution" example:"2026-08-20" extensions:"x-nullable"`
	Projects             []string                 `json:"projects"`
	ContributionsByMonth []MonthlyContributionDTO `json:"contributionsByMonth"`
	History              []PartnerContributionDTO `json:"history"`
}

// PartnerPageResponseDTO is GET /pages/parceiros.
type PartnerPageResponseDTO struct {
	Partners []PartnerPageItemDTO `json:"partners"`
}

// ParceirosHandler serves the Parceiros page route.
type ParceirosHandler struct {
	store    PartnersStore
	projects Projects
	// today is the server clock; contributionsByMonth ends at its month.
	today func() date.Date
}

func NewParceirosHandler(store PartnersStore, projects Projects) *ParceirosHandler {
	return &ParceirosHandler{store: store, projects: projects, today: date.Today}
}

func (h *ParceirosHandler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.Group("/pages").GET("/parceiros", h.parceiros)
}

// parceiros godoc
// @Summary Dados da tela Parceiros
// @Description Cada parceiro com total, contribuições, última contribuição, projetos,
// @Description contribuições dos últimos seis meses e histórico, calculados sobre as
// @Description entradas pagas ligadas a ele.
// @Tags pages
// @Produce json
// @Success 200 {object} PartnerPageResponseDTO
// @Failure 500 {object} map[string]string
// @Router /api/v1/pages/parceiros [get]
func (h *ParceirosHandler) parceiros(c *gin.Context) {
	ctx := c.Request.Context()
	partners, err := h.store.ListPartners(ctx)
	if err != nil {
		writeError(c, err)
		return
	}
	transactions, err := h.store.ListPartnerTransactions(ctx)
	if err != nil {
		writeError(c, err)
		return
	}
	// On a management outage project names are "" and drop out of `projects`,
	// as embedded names degrade everywhere else.
	projects, err := h.projects.List(ctx)
	names := make(map[int64]string, len(projects))
	if err == nil {
		for _, p := range projects {
			names[p.ID] = p.Name
		}
	}
	c.JSON(http.StatusOK, partnerPage(partners, transactions, names, h.today().Month()))
}

// partnerPage builds the response: partners in repository order (id asc),
// each with its contributions newest first (date desc, id desc). A
// contribution is a paid entrada linked to the partner; pending and
// cancelled rows, saídas and planejados don't count.
func partnerPage(partners []PartnerRow, transactions []PartnerTxRow, projectNames map[int64]string, month string) PartnerPageResponseDTO {
	contributions := make([]PartnerTxRow, 0, len(transactions))
	for _, row := range transactions {
		if row.Type == finance.TypeEntrada && row.Status == finance.StatusPago {
			contributions = append(contributions, row)
		}
	}
	sort.SliceStable(contributions, func(i, j int) bool {
		if contributions[i].Date != contributions[j].Date {
			return contributions[i].Date > contributions[j].Date
		}
		return contributions[i].ID > contributions[j].ID
	})
	byPartner := make(map[int64][]PartnerTxRow)
	for _, row := range contributions {
		byPartner[row.PartnerID] = append(byPartner[row.PartnerID], row)
	}
	months := lastMonths(month, contributionMonths)
	items := make([]PartnerPageItemDTO, 0, len(partners))
	for _, p := range partners {
		items = append(items, partnerItem(p, byPartner[p.ID], projectNames, months))
	}
	return PartnerPageResponseDTO{Partners: items}
}

func partnerItem(p PartnerRow, rows []PartnerTxRow, projectNames map[int64]string, months []string) PartnerPageItemDTO {
	item := PartnerPageItemDTO{
		ID:                   p.ID,
		Name:                 p.Name,
		Type:                 defaultPartnerType,
		Email:                defaultPartnerText,
		Phone:                defaultPartnerText,
		Contributions:        len(rows),
		Projects:             make([]string, 0),
		ContributionsByMonth: make([]MonthlyContributionDTO, 0, len(months)),
		History:              make([]PartnerContributionDTO, 0, len(rows)),
	}
	var total int64
	monthly := make(map[string]int64, len(months))
	seenProject := make(map[string]bool)
	for _, row := range rows {
		cents := contributionCents(row)
		total += cents
		if len(row.Date) >= 7 {
			monthly[row.Date[:7]] += cents
		}
		if row.RecurrenceFreq != nil && *row.RecurrenceFreq != "" {
			item.Recurring = true
		}
		if name := projectNames[row.ProjectID]; name != "" && !seenProject[name] {
			seenProject[name] = true
			item.Projects = append(item.Projects, name)
		}
		item.History = append(item.History, PartnerContributionDTO{
			ID:          row.ID,
			Description: row.Description,
			Amount:      finance.FormatCents(cents),
			Date:        row.Date,
		})
	}
	item.Total = finance.FormatCents(total)
	if len(rows) > 0 {
		last := rows[0].Date
		item.LastContribution = &last
	}
	for _, m := range months {
		item.ContributionsByMonth = append(item.ContributionsByMonth, MonthlyContributionDTO{Month: m, Amount: finance.FormatCents(monthly[m])})
	}
	return item
}

func contributionCents(row PartnerTxRow) int64 {
	cents, err := finance.ParseCents(row.Amount)
	if err != nil {
		return 0
	}
	return cents
}

// lastMonths is the n months ending at month (yyyy-mm), oldest first.
func lastMonths(month string, n int) []string {
	current, err := time.Parse(date.MonthLayout, month)
	if err != nil {
		return []string{}
	}
	months := make([]string, 0, n)
	for i := n - 1; i >= 0; i-- {
		months = append(months, current.AddDate(0, -i, 0).Format(date.MonthLayout))
	}
	return months
}
