package auth

import "github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/apperr"

// The error kinds live in internal/apperr so other packages share them; these
// aliases keep the auth package's names.
type ErrorKind = apperr.Kind

const (
	KindInvalidInput   = apperr.KindInvalidInput
	KindAuthentication = apperr.KindAuthentication
	KindForbidden      = apperr.KindForbidden
	KindNotFound       = apperr.KindNotFound
	KindConflict       = apperr.KindConflict
	KindInternal       = apperr.KindInternal
)

func errInvalidInput(format string, args ...any) error {
	return apperr.InvalidInput(format, args...)
}

func errAuthentication(format string, args ...any) error {
	return apperr.Authentication(format, args...)
}

func errForbidden(format string, args ...any) error {
	return apperr.Forbidden(format, args...)
}

func errNotFound(format string, args ...any) error {
	return apperr.NotFound(format, args...)
}

func errConflict(format string, args ...any) error {
	return apperr.Conflict(format, args...)
}

func kindOf(err error) ErrorKind { return apperr.KindOf(err) }

func messageOf(err error) string { return apperr.Message(err) }
