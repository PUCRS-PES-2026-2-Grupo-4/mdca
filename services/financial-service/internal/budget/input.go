package budget

import (
	"fmt"
	"log"
	"math"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
)

// budgetInput is the validated BudgetInput body (contract 2.2; mock:
// validacao.ts validarBudgetInput). accountId is deliberately absent: the form
// never asks for an account, so creates store NULL and updates keep whatever
// account the row already had.
type budgetInput struct {
	projectID int64
	amount    string
	period    string
}

// badAmountMessage is the mock's exact wording (period, not colon — note it
// differs from the transaction amount message).
const badAmountMessage = "Valor total inválido. Use um valor maior que zero, como 1500.50."

// readInput decodes the body and applies the validation order the mock pins:
// projectId → project existence → amount → period → one budget per project
// and period. selfID is the budget being edited (0 when creating), so an edit
// never conflicts with itself.
func (h *Handler) readInput(c *gin.Context, selfID int64) (budgetInput, bool) {
	var in budgetInput

	var body map[string]any
	if err := c.ShouldBindJSON(&body); err != nil || body == nil {
		writeBadRequest(c, "Corpo inválido.")
		return in, false
	}

	projectID, ok := body["projectId"].(float64)
	if !ok || projectID != math.Trunc(projectID) || projectID <= 0 || projectID >= float64(math.MaxInt64) {
		writeBadRequest(c, "O campo Projeto é obrigatório.")
		return in, false
	}
	in.projectID = int64(projectID)

	ctx := c.Request.Context()
	exists, err := h.projects.Exists(ctx, in.projectID)
	if err != nil {
		// A management outage must not block writes (plan decision): the
		// resolver degrades to "exists" alongside the error.
		log.Printf("budget: project %d lookup: %v", in.projectID, err)
	}
	if !exists {
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": fmt.Sprintf("Projeto %d não existe.", in.projectID)})
		return in, false
	}

	amount, ok := body["amount"].(string)
	if !ok {
		writeBadRequest(c, badAmountMessage)
		return in, false
	}
	cents, err := finance.ParseCents(amount)
	if err != nil || cents <= 0 {
		writeBadRequest(c, badAmountMessage)
		return in, false
	}
	in.amount = amount

	period, ok := body["period"].(string)
	if !ok || !validPeriods[period] {
		writeBadRequest(c, "Período inválido. Use Mensal, Semestral, Anual.")
		return in, false
	}
	in.period = period

	others, err := h.store.List(ctx, Filter{ProjectID: in.projectID, Period: in.period})
	if err != nil {
		writeError(c, err)
		return in, false
	}
	for _, other := range others {
		if other.ID != selfID {
			h.writeConflict(c, in.projectID, in.period)
			return in, false
		}
	}
	return in, true
}

// writeConflict answers 409 with the mock's message: "<Projeto> já tem um
// orçamento <periodo>." (mock: handlers/orcamentos.ts conflito). The project
// name falls back to "Projeto <id>" when management cannot resolve it.
func (h *Handler) writeConflict(c *gin.Context, projectID int64, period string) {
	name := h.projects.ResolveName(c.Request.Context(), projectID)
	if name == "" {
		name = fmt.Sprintf("Projeto %d", projectID)
	}
	c.JSON(http.StatusConflict, gin.H{"error": fmt.Sprintf("%s já tem um orçamento %s.", name, strings.ToLower(period))})
}
