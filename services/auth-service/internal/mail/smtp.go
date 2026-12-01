package mail

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/tls"
	"encoding/hex"
	"errors"
	"fmt"
	"mime"
	"mime/quotedprintable"
	"net"
	"net/mail"
	"net/smtp"
	"strconv"
	"strings"
	"time"
)

// SMTPSender delivers messages through an SMTP server with net/smtp.
type SMTPSender struct {
	// DialTimeout bounds the TCP (and implicit TLS) connection.
	DialTimeout time.Duration
	// Timeout bounds the whole conversation when ctx has no earlier deadline.
	Timeout time.Duration
	// LocalName is sent in EHLO (default "localhost").
	LocalName string
	// TLSConfig is cloned for tls/starttls; ServerName defaults to the host.
	TLSConfig *tls.Config
	// Now is the clock used for the Date header (default time.Now).
	Now func() time.Time
}

func NewSMTPSender() *SMTPSender {
	return &SMTPSender{DialTimeout: 10 * time.Second, Timeout: 30 * time.Second}
}

func (s *SMTPSender) Send(ctx context.Context, st Settings, msg Message) error {
	to, err := parseAddress("to", msg.To)
	if err != nil {
		return err
	}
	from, err := parseAddress("from", st.FromEmail)
	if err != nil {
		return err
	}
	if hasNewline(st.FromName) || hasNewline(msg.Subject) {
		return errHeaderInjection
	}
	if hasNewline(st.Host) || hasNewline(st.Username) {
		return errHeaderInjection
	}
	body, err := s.buildMessage(st, from, to, msg)
	if err != nil {
		return err
	}

	timeout := s.Timeout
	if timeout <= 0 {
		timeout = 30 * time.Second
	}
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	conn, err := s.dial(ctx, st)
	if err != nil {
		return err
	}
	if deadline, ok := ctx.Deadline(); ok {
		_ = conn.SetDeadline(deadline)
	}
	// Abort blocking reads/writes when ctx is cancelled.
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()

	c, err := smtp.NewClient(conn, st.Host)
	if err != nil {
		_ = conn.Close()
		return fmt.Errorf("smtp handshake: %w", err)
	}
	defer c.Close()

	localName := s.LocalName
	if localName == "" {
		localName = "localhost"
	}
	if err := c.Hello(localName); err != nil {
		return fmt.Errorf("smtp EHLO: %w", err)
	}

	if st.Security == SecurityStartTLS {
		if ok, _ := c.Extension("STARTTLS"); !ok {
			return errors.New("o servidor SMTP não oferece STARTTLS")
		}
		if err := c.StartTLS(s.tlsConfig(st.Host)); err != nil {
			return fmt.Errorf("smtp STARTTLS: %w", err)
		}
	}

	if st.Username != "" {
		if ok, _ := c.Extension("AUTH"); !ok {
			return errors.New("o servidor SMTP não oferece autenticação (AUTH)")
		}
		var auth smtp.Auth
		if st.Security == SecurityNone {
			// net/smtp's PlainAuth refuses unencrypted connections to
			// non-localhost hosts. "none" is an explicit admin choice (dev mail
			// sinks), so allow PLAIN over it there and only there.
			auth = insecurePlainAuth{username: st.Username, password: st.Password}
		} else {
			auth = smtp.PlainAuth("", st.Username, st.Password, st.Host)
		}
		if err := c.Auth(auth); err != nil {
			return fmt.Errorf("smtp AUTH: %w", err)
		}
	}

	if err := c.Mail(from); err != nil {
		return fmt.Errorf("smtp MAIL FROM: %w", err)
	}
	if err := c.Rcpt(to); err != nil {
		return fmt.Errorf("smtp RCPT TO: %w", err)
	}
	w, err := c.Data()
	if err != nil {
		return fmt.Errorf("smtp DATA: %w", err)
	}
	if _, err := w.Write(body); err != nil {
		return fmt.Errorf("smtp DATA: %w", err)
	}
	if err := w.Close(); err != nil {
		return fmt.Errorf("smtp DATA: %w", err)
	}
	if err := c.Quit(); err != nil {
		return fmt.Errorf("smtp QUIT: %w", err)
	}
	return nil
}

func (s *SMTPSender) dial(ctx context.Context, st Settings) (net.Conn, error) {
	if st.Host == "" || st.Port <= 0 || st.Port > 65535 {
		return nil, errors.New("host/porta SMTP inválidos")
	}
	addr := net.JoinHostPort(st.Host, strconv.Itoa(st.Port))
	dialTimeout := s.DialTimeout
	if dialTimeout <= 0 {
		dialTimeout = 10 * time.Second
	}
	netDialer := &net.Dialer{Timeout: dialTimeout}

	switch st.Security {
	case SecurityTLS:
		d := &tls.Dialer{NetDialer: netDialer, Config: s.tlsConfig(st.Host)}
		conn, err := d.DialContext(ctx, "tcp", addr)
		if err != nil {
			return nil, fmt.Errorf("conexão TLS com %s: %w", addr, err)
		}
		return conn, nil
	case SecurityStartTLS, SecurityNone:
		conn, err := netDialer.DialContext(ctx, "tcp", addr)
		if err != nil {
			return nil, fmt.Errorf("conexão com %s: %w", addr, err)
		}
		return conn, nil
	default:
		return nil, fmt.Errorf("modo de segurança SMTP inválido: %q", st.Security)
	}
}

func (s *SMTPSender) tlsConfig(host string) *tls.Config {
	var cfg *tls.Config
	if s.TLSConfig != nil {
		cfg = s.TLSConfig.Clone()
	} else {
		cfg = &tls.Config{MinVersion: tls.VersionTLS12}
	}
	if cfg.ServerName == "" {
		cfg.ServerName = host
	}
	return cfg
}

func (s *SMTPSender) buildMessage(st Settings, from, to string, msg Message) ([]byte, error) {
	now := time.Now
	if s.Now != nil {
		now = s.Now
	}
	id, err := messageID(from)
	if err != nil {
		return nil, err
	}

	var buf bytes.Buffer
	header := func(name, value string) {
		buf.WriteString(name)
		buf.WriteString(": ")
		buf.WriteString(value)
		buf.WriteString("\r\n")
	}
	// net/mail encodes non-ASCII display names as RFC 2047 words.
	header("From", (&mail.Address{Name: st.FromName, Address: from}).String())
	header("To", (&mail.Address{Address: to}).String())
	header("Subject", mime.QEncoding.Encode("UTF-8", msg.Subject))
	header("Date", now().Format(time.RFC1123Z))
	header("Message-ID", id)
	header("MIME-Version", "1.0")
	header("Content-Type", "text/plain; charset=UTF-8")
	header("Content-Transfer-Encoding", "quoted-printable")
	buf.WriteString("\r\n")

	qp := quotedprintable.NewWriter(&buf)
	// Text mode: "\n" line breaks become CRLF.
	if _, err := qp.Write([]byte(strings.ReplaceAll(msg.Text, "\r\n", "\n"))); err != nil {
		return nil, err
	}
	if err := qp.Close(); err != nil {
		return nil, err
	}
	buf.WriteString("\r\n")
	return buf.Bytes(), nil
}

func messageID(from string) (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	domain := "localhost"
	if at := strings.LastIndex(from, "@"); at >= 0 && at+1 < len(from) {
		domain = from[at+1:]
	}
	return "<" + hex.EncodeToString(b) + "@" + domain + ">", nil
}

// insecurePlainAuth is SASL PLAIN without net/smtp's TLS requirement. It is
// only used when the admin explicitly configured security "none".
type insecurePlainAuth struct {
	username, password string
}

func (a insecurePlainAuth) Start(*smtp.ServerInfo) (string, []byte, error) {
	return "PLAIN", []byte("\x00" + a.username + "\x00" + a.password), nil
}

func (a insecurePlainAuth) Next(_ []byte, more bool) ([]byte, error) {
	if more {
		return nil, errors.New("unexpected server challenge")
	}
	return nil, nil
}
