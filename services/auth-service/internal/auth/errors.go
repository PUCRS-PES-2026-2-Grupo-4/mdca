package auth

import (
	"errors"
	"fmt"
)

type ErrorKind string

const (
	KindInvalidInput   ErrorKind = "invalid_input"
	KindAuthentication ErrorKind = "authentication"
	KindForbidden      ErrorKind = "forbidden"
	KindNotFound       ErrorKind = "not_found"
	KindConflict       ErrorKind = "conflict"
	KindInternal       ErrorKind = "internal"
)

type serviceError struct {
	Kind ErrorKind
	Msg  string
}

func (e *serviceError) Error() string { return e.Msg }

func errInvalidInput(format string, args ...any) error {
	return &serviceError{Kind: KindInvalidInput, Msg: fmt.Sprintf(format, args...)}
}

func errAuthentication(format string, args ...any) error {
	return &serviceError{Kind: KindAuthentication, Msg: fmt.Sprintf(format, args...)}
}

func errForbidden(format string, args ...any) error {
	return &serviceError{Kind: KindForbidden, Msg: fmt.Sprintf(format, args...)}
}

func errNotFound(format string, args ...any) error {
	return &serviceError{Kind: KindNotFound, Msg: fmt.Sprintf(format, args...)}
}

func errConflict(format string, args ...any) error {
	return &serviceError{Kind: KindConflict, Msg: fmt.Sprintf(format, args...)}
}

func kindOf(err error) ErrorKind {
	var se *serviceError
	if errors.As(err, &se) {
		return se.Kind
	}
	return KindInternal
}

func messageOf(err error) string {
	var se *serviceError
	if errors.As(err, &se) {
		return se.Msg
	}
	return "Erro interno do servidor."
}
