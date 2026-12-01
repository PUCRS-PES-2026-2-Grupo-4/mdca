package mail

import (
	"context"
	"fmt"
	"io"
	"os"
	"sync"
)

// LogSender writes e-mails to a writer (stdout by default) instead of sending
// them. Selected with MAIL_DRIVER=log for development; it ignores the SMTP
// settings, so it works before any are saved.
type LogSender struct {
	mu  sync.Mutex
	out io.Writer
}

func NewLogSender(out io.Writer) *LogSender {
	if out == nil {
		out = os.Stdout
	}
	return &LogSender{out: out}
}

func (s *LogSender) Send(_ context.Context, _ Settings, msg Message) error {
	if _, err := parseAddress("to", msg.To); err != nil {
		return err
	}
	if hasNewline(msg.Subject) {
		return errHeaderInjection
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := fmt.Fprintf(s.out,
		"[mail:log] ---- e-mail ----\nPara: %s\nAssunto: %s\n\n%s\n[mail:log] ---- fim ----\n",
		msg.To, msg.Subject, msg.Text)
	return err
}
