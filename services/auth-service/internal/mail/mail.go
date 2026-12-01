// Package mail sends e-mails (SMTP or log driver) and manages the SMTP
// settings that admins configure through the API.
package mail

import (
	"context"
	"errors"
	"fmt"
	"net/mail"
	"strings"
)

const (
	SecurityStartTLS = "starttls"
	SecurityTLS      = "tls"
	SecurityNone     = "none"
)

// Securities lists the accepted connection security modes.
var Securities = []string{SecurityStartTLS, SecurityTLS, SecurityNone}

func IsValidSecurity(s string) bool {
	for _, v := range Securities {
		if v == s {
			return true
		}
	}
	return false
}

// Settings is a decrypted SMTP configuration ready to be used by a Sender.
type Settings struct {
	Host      string
	Port      int
	Security  string
	Username  string
	Password  string
	FromEmail string
	FromName  string
}

// Message is a plain-text e-mail to a single recipient.
type Message struct {
	To      string
	Subject string
	Text    string
}

// Sender delivers a message using the given settings.
type Sender interface {
	Send(ctx context.Context, settings Settings, msg Message) error
}

// ErrNotConfigured is returned when the SMTP settings were never saved.
var ErrNotConfigured = errors.New("mail: SMTP settings are not configured")

var errHeaderInjection = errors.New("mail: header value contains CR or LF")

func hasNewline(s string) bool { return strings.ContainsAny(s, "\r\n") }

// parseAddress accepts a bare e-mail address ("user@example.com") and rejects
// CR/LF so it can be written into headers and SMTP commands safely.
func parseAddress(field, value string) (string, error) {
	if hasNewline(value) {
		return "", fmt.Errorf("%s: %w", field, errHeaderInjection)
	}
	addr, err := mail.ParseAddress(value)
	if err != nil || addr.Name != "" || addr.Address != strings.TrimSpace(value) {
		return "", fmt.Errorf("mail: invalid %s address %q", field, value)
	}
	return addr.Address, nil
}

// ValidAddress reports whether value is a bare, well-formed e-mail address.
func ValidAddress(value string) bool {
	_, err := parseAddress("address", value)
	return err == nil
}
