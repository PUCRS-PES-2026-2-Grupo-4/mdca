package transaction

import (
	"bytes"
	"encoding/json"
	"io"
	"log"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
)

// Error catalogue. Every message is the mock's exact wording because the
// frontend surfaces them (mock: validacao.ts and handlers/*.ts).
const (
	msgBodyInvalid     = "Corpo da requisição inválido."
	msgDescriptionReq  = "description é obrigatória."
	msgDescriptionLong = "description muito longa: máximo 200 caracteres."
	msgTypeInvalid     = "type inválido. Use entrada, saida, planejado."
	msgCancelByRoute   = "Para cancelar, use POST /transactions/{id}/cancellation com o motivo."
	msgStatusInvalid   = "status inválido. Use pago, pendente."
	msgAmountInvalid   = "amount inválido. Use um decimal maior que zero, como \"1500.50\"."
	msgDateInvalid     = "date inválida. Use yyyy-mm-dd."
	msgFreqInvalid     = "recurrence.frequency inválida. Use mensal, quinzenal, semanal."
	msgEndCountInvalid = "recurrence.end.value deve ser o número de ocorrências."
	msgEndDateInvalid  = "recurrence.end.value deve ser uma data yyyy-mm-dd."
	msgEndModeInvalid  = "recurrence.end.mode inválido. Use nunca, ocorrencias, data."
	msgDeleteReasonReq = "Informe o motivo (reason)."
	msgTxNotFound      = "Lançamento não encontrado."
	msgTxCancelledEdit = "Lançamento cancelado não pode ser editado. Reative antes."
	msgCancelAlready   = "Lançamento já está cancelado."
	msgReactivateNot   = "Lançamento não está cancelado."
	msgPayOnlyPending  = "Só é possível registrar o pagamento de um lançamento pendente."
)

var (
	// amountPattern mirrors the mock's VALOR regex.
	amountPattern = regexp.MustCompile(`^\d{1,12}(\.\d{1,2})?$`)
	// datePattern mirrors the mock's DATA regex (format only; calendar
	// validity is checked separately so both failures share msgDateInvalid).
	datePattern = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)
	// occurrencePattern mirrors the mock's /^[1-9]\d*$/ end-value test.
	occurrencePattern = regexp.MustCompile(`^[1-9]\d*$`)
)

// maxDescriptionLength is transactions.description's VARCHAR(200). Postgres
// counts characters, so the check counts runes of the trimmed value.
const maxDescriptionLength = 200

var (
	allowedTypes       = []string{finance.TypeEntrada, finance.TypeSaida, finance.TypePlanejado}
	allowedStatuses    = []string{finance.StatusPago, finance.StatusPendente, finance.StatusCancelado}
	allowedFrequencies = []string{finance.FrequencyMensal, finance.FrequencyQuinzenal, finance.FrequencySemanal}
)

// input is a validated TransactionInput body (contract 2.1), ready to be
// applied to a model row.
type input struct {
	description string
	typ         string
	status      string
	amount      string // normalised to two decimals
	date        date.Date
	categoryID  int64
	projectID   int64
	accountID   int64
	partnerID   *int64
	notes       string
	recurrence  *finance.Recurrence
	budgetID    *int64 // nil when absent or null — the row keeps its value
	pairedID    *int64 // nil when absent or null — the row keeps its value
}

// applyTo copies the validated fields onto the row being created or edited.
// budgetId/pairedTransactionId only overwrite when present, so an edit that
// does not mention them keeps whatever the row had (the mock never drops
// them either).
func (in input) applyTo(t *Transaction) {
	t.Description = in.description
	t.Type = in.typ
	t.Status = in.status
	t.Amount = in.amount
	t.Date = in.date
	t.CategoryID = in.categoryID
	t.ProjectID = in.projectID
	t.AccountID = in.accountID
	t.PartnerID = in.partnerID
	t.Notes = in.notes
	setRecurrence(t, in.recurrence)
	if in.budgetID != nil {
		t.BudgetID = in.budgetID
	}
	if in.pairedID != nil {
		t.PairedTransactionID = in.pairedID
	}
}

func setRecurrence(t *Transaction, recurrence *finance.Recurrence) {
	if recurrence == nil {
		t.RecurrenceFrequency = nil
		t.RecurrenceEndMode = nil
		t.RecurrenceEndValue = nil
		return
	}
	frequency := recurrence.Frequency
	endMode := recurrence.EndMode
	t.RecurrenceFrequency = &frequency
	t.RecurrenceEndMode = &endMode
	if recurrence.EndValue == "" {
		t.RecurrenceEndValue = nil
		return
	}
	endValue := recurrence.EndValue
	t.RecurrenceEndValue = &endValue
}

// readInput decodes and validates the body following the exact order the
// mock pins (validacao.ts validarTransactionInput): description → type →
// status → amount → date → partner → category → project → account →
// recurrence → notes. Reference misses answer 422, everything else 400.
func (h *Handler) readInput(c *gin.Context) (input, bool) {
	var in input

	fields, ok := readFields(c)
	if !ok {
		return in, false
	}

	description, isText := fieldText(fields, "description")
	description = strings.TrimSpace(description)
	if !isText || description == "" {
		writeBadRequest(c, msgDescriptionReq)
		return in, false
	}
	if utf8.RuneCountInString(description) > maxDescriptionLength {
		writeBadRequest(c, msgDescriptionLong)
		return in, false
	}

	typ, isText := fieldText(fields, "type")
	if !isText || !isOneOf(typ, allowedTypes) {
		writeBadRequest(c, msgTypeInvalid)
		return in, false
	}

	status, statusIsText := fieldText(fields, "status")
	if statusIsText && status == finance.StatusCancelado {
		writeBadRequest(c, msgCancelByRoute)
		return in, false
	}
	if !statusIsText || (status != finance.StatusPago && status != finance.StatusPendente) {
		writeBadRequest(c, msgStatusInvalid)
		return in, false
	}

	amount, amountIsText := fieldText(fields, "amount")
	if !amountIsText || !amountPattern.MatchString(amount) {
		writeBadRequest(c, msgAmountInvalid)
		return in, false
	}
	cents, err := finance.ParseCents(amount)
	if err != nil || cents <= 0 {
		writeBadRequest(c, msgAmountInvalid)
		return in, false
	}

	dateValue, dateIsText := fieldText(fields, "date")
	if !dateIsText || !isCalendarDate(dateValue) {
		writeBadRequest(c, msgDateInvalid)
		return in, false
	}
	parsedDate, _ := date.Parse(dateValue)

	partnerID, ok := h.readPartner(c, fields)
	if !ok {
		return in, false
	}
	categoryID, ok := h.readReference(c, fields, "categoryId", "Categoria")
	if !ok {
		return in, false
	}
	projectID, ok := h.readProject(c, fields)
	if !ok {
		return in, false
	}
	accountID, ok := h.readAccount(c, fields, projectID)
	if !ok {
		return in, false
	}

	recurrence, message := parseRecurrence(fields["recurrence"])
	if message != "" {
		writeBadRequest(c, message)
		return in, false
	}

	// notes has no failure mode: anything but a string becomes "".
	notes, _ := fieldText(fields, "notes")

	return input{
		description: description,
		typ:         typ,
		status:      status,
		amount:      finance.FormatCents(cents),
		date:        parsedDate,
		categoryID:  categoryID,
		projectID:   projectID,
		accountID:   accountID,
		partnerID:   partnerID,
		notes:       notes,
		recurrence:  recurrence,
		budgetID:    optionalID(fields, "budgetId"),
		pairedID:    optionalID(fields, "pairedTransactionId"),
	}, true
}

// readReference checks a required id field: absent or non-integer is a 400,
// an unknown row is a 422 (mock: referencia).
func (h *Handler) readReference(c *gin.Context, fields map[string]json.RawMessage, name, label string) (int64, bool) {
	id, found := idNumber(fields[name])
	if !found {
		writeBadRequest(c, name+" é obrigatório.")
		return 0, false
	}
	exists, err := h.store.ExistsCategory(c.Request.Context(), id)
	if err != nil {
		writeError(c, err)
		return 0, false
	}
	if !exists {
		writeUnprocessable(c, label, id)
		return 0, false
	}
	return id, true
}

// readAccount checks accountId like readReference and also requires the
// account to belong to projectID: a transaction's project is its account's.
func (h *Handler) readAccount(c *gin.Context, fields map[string]json.RawMessage, projectID int64) (int64, bool) {
	id, found := idNumber(fields["accountId"])
	if !found {
		writeBadRequest(c, "accountId é obrigatório.")
		return 0, false
	}
	accountProject, exists, err := h.store.AccountProject(c.Request.Context(), id)
	if err != nil {
		writeError(c, err)
		return 0, false
	}
	if !exists {
		writeUnprocessable(c, "Conta", id)
		return 0, false
	}
	if accountProject != projectID {
		writeAccountOutsideProject(c, id, projectID)
		return 0, false
	}
	return id, true
}

// readPartner handles the optional partnerId: absent/null clears the field.
func (h *Handler) readPartner(c *gin.Context, fields map[string]json.RawMessage) (*int64, bool) {
	raw, present := fields["partnerId"]
	if !present || isJSONNull(raw) {
		return nil, true
	}
	id, found := idNumber(raw)
	if !found {
		writeBadRequest(c, "partnerId é obrigatório.")
		return nil, false
	}
	exists, err := h.store.ExistsPartner(c.Request.Context(), id)
	if err != nil {
		writeError(c, err)
		return nil, false
	}
	if !exists {
		writeUnprocessable(c, "Parceiro", id)
		return nil, false
	}
	return &id, true
}

// readProject checks projectId through the management resolver. A resolver
// outage must not block writes (plan decision): it degrades to "exists".
func (h *Handler) readProject(c *gin.Context, fields map[string]json.RawMessage) (int64, bool) {
	id, found := idNumber(fields["projectId"])
	if !found {
		writeBadRequest(c, "projectId é obrigatório.")
		return 0, false
	}
	exists, err := h.projects.Exists(c.Request.Context(), id)
	if err != nil {
		log.Printf("transaction: project %d lookup: %v", id, err)
	}
	if !exists {
		writeUnprocessable(c, "Projeto", id)
		return 0, false
	}
	return id, true
}

// parseRecurrence applies the mock's recorrencia() rules. It returns the
// recurrence (nil when the field is absent or null) and, when invalid, the
// message for the 400 response.
func parseRecurrence(raw json.RawMessage) (*finance.Recurrence, string) {
	if !present(raw) {
		return nil, ""
	}
	var body map[string]json.RawMessage
	if json.Unmarshal(raw, &body) != nil || body == nil {
		return nil, msgFreqInvalid
	}
	frequency, isText := fieldText(body, "frequency")
	if !isText || !isOneOf(frequency, allowedFrequencies) {
		return nil, msgFreqInvalid
	}

	recurrence := &finance.Recurrence{Frequency: frequency, EndMode: finance.EndModeNunca}
	endRaw := body["end"]
	if !present(endRaw) {
		return recurrence, ""
	}
	var end map[string]json.RawMessage
	if json.Unmarshal(endRaw, &end) != nil || end == nil {
		return nil, msgEndModeInvalid
	}
	mode, isText := fieldText(end, "mode")
	if !isText {
		return nil, msgEndModeInvalid
	}
	switch mode {
	case finance.EndModeNunca:
		return recurrence, ""
	case finance.EndModeOcorrencias:
		value := occurrenceValue(end["value"])
		if !occurrencePattern.MatchString(value) {
			return nil, msgEndCountInvalid
		}
		recurrence.EndMode = mode
		recurrence.EndValue = value
		return recurrence, ""
	case finance.EndModeData:
		value, isText := fieldText(end, "value")
		if !isText || !isCalendarDate(value) {
			return nil, msgEndDateInvalid
		}
		recurrence.EndMode = mode
		recurrence.EndValue = value
		return recurrence, ""
	default:
		return nil, msgEndModeInvalid
	}
}

// readFields decodes the body the way the mock does: malformed JSON, null
// and non-object scalars are rejected; an array carries no named fields, so
// it falls through to the per-field checks and fails on description.
func readFields(c *gin.Context) (map[string]json.RawMessage, bool) {
	data, err := io.ReadAll(c.Request.Body)
	if err != nil || !json.Valid(data) {
		writeBadRequest(c, msgBodyInvalid)
		return nil, false
	}
	var fields map[string]json.RawMessage
	if unmarshalErr := json.Unmarshal(data, &fields); unmarshalErr != nil || fields == nil {
		trimmed := bytes.TrimSpace(data)
		if unmarshalErr != nil && len(trimmed) > 0 && trimmed[0] == '[' {
			return map[string]json.RawMessage{}, true
		}
		writeBadRequest(c, msgBodyInvalid)
		return nil, false
	}
	return fields, true
}

// bodyStringField reads one string field from an arbitrary JSON body;
// anything that is not an object holding a string yields "" (mock:
// request.json().catch(() => null) + motivoObrigatorio).
func bodyStringField(c *gin.Context, name string) string {
	data, err := io.ReadAll(c.Request.Body)
	if err != nil || !json.Valid(data) {
		return ""
	}
	var body any
	if json.Unmarshal(data, &body) != nil {
		return ""
	}
	fields, ok := body.(map[string]any)
	if !ok {
		return ""
	}
	raw, exists := fields[name]
	if !exists {
		return ""
	}
	value, ok := raw.(string)
	if !ok {
		return ""
	}
	return value
}

// paymentDate reads the optional payment body. An absent, null or malformed
// body means "today"; a present value must be a calendar date (mock:
// handlers/transacoes.ts).
func paymentDate(c *gin.Context) (date.Date, bool) {
	today := date.Today()
	data, err := io.ReadAll(c.Request.Body)
	if err != nil || !json.Valid(data) {
		return today, true
	}
	var body any
	if json.Unmarshal(data, &body) != nil {
		return today, true
	}
	fields, ok := body.(map[string]any)
	if !ok {
		return today, true
	}
	raw, exists := fields["date"]
	if !exists || raw == nil {
		return today, true
	}
	value, isString := raw.(string)
	if !isString || !isCalendarDate(value) {
		writeBadRequest(c, msgDateInvalid)
		return date.Date{}, false
	}
	parsed, err := date.Parse(value)
	if err != nil {
		writeBadRequest(c, msgDateInvalid)
		return date.Date{}, false
	}
	return parsed, true
}

// motivoObrigatorio is the shared delete/cancel reason rule: a non-empty
// trimmed string (mock: validacao.ts motivoObrigatorio).
func motivoObrigatorio(reason string) (string, bool) {
	trimmed := strings.TrimSpace(reason)
	if trimmed == "" {
		return "", false
	}
	return trimmed, true
}

// fieldText returns the JSON string behind name.
func fieldText(fields map[string]json.RawMessage, name string) (string, bool) {
	raw, ok := fields[name]
	if !ok || !present(raw) {
		return "", false
	}
	var text string
	if err := json.Unmarshal(raw, &text); err != nil {
		return "", false
	}
	return text, true
}

// optionalID returns the positive id behind name, or nil when the field is
// absent, null or not a usable id — legacy extras are accepted leniently.
func optionalID(fields map[string]json.RawMessage, name string) *int64 {
	raw, ok := fields[name]
	if !ok || !present(raw) {
		return nil
	}
	id, found := idNumber(raw)
	if !found || id <= 0 {
		return nil
	}
	return &id
}

// idNumber accepts exactly what the mock's referencia() accepts: a JSON
// number that is an integer (1.0 and 1e2 included).
func idNumber(raw json.RawMessage) (int64, bool) {
	if !present(raw) {
		return 0, false
	}
	// encoding/json happily decodes "1" into a json.Number; the mock's
	// referencia() rejects anything whose typeof is not "number".
	if trimmed := bytes.TrimSpace(raw); len(trimmed) > 0 && trimmed[0] == '"' {
		return 0, false
	}
	var number json.Number
	if err := json.Unmarshal(raw, &number); err != nil {
		return 0, false
	}
	if id, err := strconv.ParseInt(string(number), 10, 64); err == nil {
		return id, true
	}
	value, err := number.Float64()
	if err != nil || value != math.Trunc(value) || value >= math.MaxInt64 || value <= math.MinInt64 {
		return 0, false
	}
	return int64(value), true
}

// occurrenceValue coerces end.value the way the mock's String(x) coercion
// would before the occurrence-count regex test.
func occurrenceValue(raw json.RawMessage) string {
	if !present(raw) {
		return ""
	}
	var text string
	if err := json.Unmarshal(raw, &text); err == nil {
		return text
	}
	var number json.Number
	if err := json.Unmarshal(raw, &number); err == nil {
		if value, err := number.Float64(); err == nil {
			return strconv.FormatFloat(value, 'f', -1, 64)
		}
	}
	return ""
}

// isCalendarDate checks the yyyy-mm-dd format and that the day exists.
func isCalendarDate(value string) bool {
	if !datePattern.MatchString(value) {
		return false
	}
	_, err := time.Parse(date.Layout, value)
	return err == nil
}

// present reports whether a raw JSON value exists and is not null.
func present(raw json.RawMessage) bool {
	return len(raw) > 0 && !bytes.Equal(bytes.TrimSpace(raw), []byte("null"))
}

func isJSONNull(raw json.RawMessage) bool {
	return bytes.Equal(bytes.TrimSpace(raw), []byte("null"))
}

func isOneOf(value string, allowed []string) bool {
	for _, candidate := range allowed {
		if value == candidate {
			return true
		}
	}
	return false
}
