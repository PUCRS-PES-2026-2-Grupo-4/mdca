// Package audit tells the database who is writing and why, so the
// audit_log_capture_v1 trigger (migration 202611190001) can record it next to
// the row's before/after.
package audit

import (
	"context"
	"strconv"

	"github.com/uptrace/bun"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/auth"
)

// Actions the Auditoria page knows (contract 1.7). Without one, the trigger
// derives criado/editado/excluido from the SQL operation.
const (
	ActionCreated     = "criado"
	ActionEdited      = "editado"
	ActionCancelled   = "cancelado"
	ActionReactivated = "reativado"
	ActionDeleted     = "excluido"
	ActionRestored    = "restaurado"
	ActionPaid        = "pago"
)

// Context describes one write. EntityID scopes Action and Reason to that row:
// other rows the same transaction touches are recorded with the plain
// operation. Leave it empty when the row has no id yet (an INSERT).
type Context struct {
	Actor    *auth.User
	Action   string
	Reason   string
	EntityID int64
}

// Apply sets the context as transaction-local settings. It must run inside
// the database transaction that does the write: outside one the settings
// vanish with the statement and the trigger records actor NULL.
func Apply(ctx context.Context, db bun.IDB, a Context) error {
	var actorID, actorName, actorEmail string
	if a.Actor != nil {
		actorID = strconv.FormatInt(a.Actor.ID, 10)
		actorName = a.Actor.Username
		actorEmail = a.Actor.Email
	}
	var entityID string
	if a.EntityID != 0 {
		entityID = strconv.FormatInt(a.EntityID, 10)
	}
	_, err := db.ExecContext(ctx, `SELECT
		set_config('app.actor_id', ?, true),
		set_config('app.actor_name', ?, true),
		set_config('app.actor_email', ?, true),
		set_config('app.action', ?, true),
		set_config('app.reason', ?, true),
		set_config('app.entity_id', ?, true)`,
		actorID, actorName, actorEmail, a.Action, a.Reason, entityID)
	return err
}
