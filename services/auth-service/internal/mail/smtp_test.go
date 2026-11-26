package mail

import (
	"bufio"
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/base64"
	"errors"
	"io"
	"math/big"
	"mime"
	"mime/quotedprintable"
	"net"
	"net/mail"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"
)

// fakeSMTP is a minimal SMTP server on a real net.Listener that records the
// envelope and the DATA of each session.
type fakeSMTP struct {
	t        *testing.T
	ln       net.Listener
	startTLS bool
	// tlsConfig, when set, makes STARTTLS actually upgrade the connection.
	tlsConfig *tls.Config
	// noAuth hides the AUTH extension; authReply overrides the AUTH answer.
	noAuth    bool
	authReply string

	mu          sync.Mutex
	from        string
	rcpt        []string
	data        string
	auth        string
	authOverTLS bool
	commands    []string
	done        chan struct{}
}

func newFakeSMTP(t *testing.T, startTLS bool) *fakeSMTP {
	t.Helper()
	return startFakeSMTP(t, &fakeSMTP{startTLS: startTLS}, false)
}

// startFakeSMTP serves s; with implicitTLS the listener speaks TLS from the
// first byte (s.tlsConfig is required then).
func startFakeSMTP(t *testing.T, s *fakeSMTP, implicitTLS bool) *fakeSMTP {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	if implicitTLS {
		ln = tls.NewListener(ln, s.tlsConfig)
	}
	s.t, s.ln, s.done = t, ln, make(chan struct{})
	t.Cleanup(func() { _ = ln.Close() })
	go s.serve()
	return s
}

func (s *fakeSMTP) port() int { return s.ln.Addr().(*net.TCPAddr).Port }

func (s *fakeSMTP) serve() {
	defer close(s.done)
	conn, err := s.ln.Accept()
	if err != nil {
		return
	}
	defer func() { _ = conn.Close() }()
	_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
	r := bufio.NewReader(conn)
	write := func(line string) { _, _ = io.WriteString(conn, line+"\r\n") }
	_, secure := conn.(*tls.Conn)

	write("220 fake ESMTP")
	for {
		line, err := r.ReadString('\n')
		if err != nil {
			return
		}
		line = strings.TrimRight(line, "\r\n")
		s.mu.Lock()
		s.commands = append(s.commands, line)
		s.mu.Unlock()
		verb := strings.ToUpper(strings.SplitN(line, " ", 2)[0])
		switch verb {
		case "EHLO":
			write("250-fake")
			if s.startTLS && !secure {
				write("250-STARTTLS")
			}
			if !s.noAuth {
				write("250-AUTH PLAIN")
			}
			write("250 8BITMIME")
		case "STARTTLS":
			if s.tlsConfig == nil || secure {
				write("454 TLS not available")
				continue
			}
			write("220 Ready to start TLS")
			tlsConn := tls.Server(conn, s.tlsConfig)
			if err := tlsConn.Handshake(); err != nil {
				return
			}
			conn, secure = tlsConn, true
			r = bufio.NewReader(conn)
		case "AUTH":
			s.mu.Lock()
			s.auth = line
			s.authOverTLS = secure
			s.mu.Unlock()
			if s.authReply != "" {
				write(s.authReply)
				continue
			}
			write("235 2.7.0 Authentication successful")
		case "MAIL":
			s.mu.Lock()
			s.from = line
			s.mu.Unlock()
			write("250 OK")
		case "RCPT":
			s.mu.Lock()
			s.rcpt = append(s.rcpt, line)
			s.mu.Unlock()
			write("250 OK")
		case "DATA":
			write("354 End data with <CR><LF>.<CR><LF>")
			var buf strings.Builder
			for {
				l, err := r.ReadString('\n')
				if err != nil {
					return
				}
				if l == ".\r\n" {
					break
				}
				// Undo dot-stuffing (RFC 5321 4.5.2).
				buf.WriteString(strings.TrimPrefix(l, "."))
			}
			s.mu.Lock()
			s.data = buf.String()
			s.mu.Unlock()
			write("250 OK queued")
		case "QUIT":
			write("221 Bye")
			return
		default:
			write("250 OK")
		}
	}
}

func (s *fakeSMTP) wait(t *testing.T) {
	t.Helper()
	select {
	case <-s.done:
	case <-time.After(5 * time.Second):
		t.Fatal("fake SMTP server did not finish")
	}
}

func testSettings(port int) Settings {
	return Settings{
		Host:      "127.0.0.1",
		Port:      port,
		Security:  SecurityNone,
		FromEmail: "no-reply@mdca.test",
		FromName:  "MDCA Notificações",
	}
}

func TestSMTPSenderNoneMode(t *testing.T) {
	srv := newFakeSMTP(t, false)
	sender := NewSMTPSender()
	sender.Now = func() time.Time { return time.Date(2026, 11, 26, 10, 0, 0, 0, time.UTC) }
	st := testSettings(srv.port())
	st.Username = "mailer"
	st.Password = "s3cret"

	msg := Message{
		To:      "joao@example.com",
		Subject: "Código de recuperação",
		Text:    "Olá, João!\nSeu código é 123456.\n.linha com ponto\n",
	}
	if err := sender.Send(context.Background(), st, msg); err != nil {
		t.Fatalf("send: %v", err)
	}
	srv.wait(t)

	if srv.from != "MAIL FROM:<no-reply@mdca.test> BODY=8BITMIME" && srv.from != "MAIL FROM:<no-reply@mdca.test>" {
		t.Errorf("unexpected MAIL FROM: %q", srv.from)
	}
	if len(srv.rcpt) != 1 || srv.rcpt[0] != "RCPT TO:<joao@example.com>" {
		t.Errorf("unexpected RCPT: %v", srv.rcpt)
	}
	wantAuth := "AUTH PLAIN " + base64.StdEncoding.EncodeToString([]byte("\x00mailer\x00s3cret"))
	if srv.auth != wantAuth {
		t.Errorf("unexpected AUTH: %q", srv.auth)
	}

	parsed, err := mail.ReadMessage(strings.NewReader(srv.data))
	if err != nil {
		t.Fatalf("parse message: %v\n%s", err, srv.data)
	}
	h := parsed.Header
	dec := new(mime.WordDecoder)
	from, err := h.AddressList("From")
	if err != nil || len(from) != 1 || from[0].Name != "MDCA Notificações" || from[0].Address != "no-reply@mdca.test" {
		t.Errorf("unexpected From: %q (%v)", h.Get("From"), err)
	}
	if !strings.HasPrefix(h.Get("From"), "=?utf-8?q?") && !strings.HasPrefix(h.Get("From"), "=?UTF-8?q?") {
		t.Errorf("From name must be RFC 2047 encoded: %q", h.Get("From"))
	}
	if h.Get("To") != "<joao@example.com>" {
		t.Errorf("unexpected To: %q", h.Get("To"))
	}
	if subj, _ := dec.DecodeHeader(h.Get("Subject")); subj != msg.Subject {
		t.Errorf("unexpected Subject: %q -> %q", h.Get("Subject"), subj)
	}
	if strings.Contains(h.Get("Subject"), "ó") {
		t.Errorf("Subject must be encoded: %q", h.Get("Subject"))
	}
	if h.Get("Date") != "Thu, 26 Nov 2026 10:00:00 +0000" {
		t.Errorf("unexpected Date: %q", h.Get("Date"))
	}
	if id := h.Get("Message-ID"); !strings.HasPrefix(id, "<") || !strings.HasSuffix(id, "@mdca.test>") {
		t.Errorf("unexpected Message-ID: %q", id)
	}
	if h.Get("MIME-Version") != "1.0" || h.Get("Content-Type") != "text/plain; charset=UTF-8" ||
		h.Get("Content-Transfer-Encoding") != "quoted-printable" {
		t.Errorf("unexpected MIME headers: %v", h)
	}

	body, err := io.ReadAll(quotedprintable.NewReader(parsed.Body))
	if err != nil {
		t.Fatal(err)
	}
	wantBody := "Olá, João!\r\nSeu código é 123456.\r\n.linha com ponto\r\n"
	if !bytes.HasPrefix(body, []byte(wantBody)) {
		t.Errorf("unexpected body:\n%q\nwant prefix\n%q", body, wantBody)
	}
}

func TestSMTPSenderNoAuthWithoutUsername(t *testing.T) {
	srv := newFakeSMTP(t, false)
	if err := NewSMTPSender().Send(context.Background(), testSettings(srv.port()), Message{To: "a@example.com", Subject: "Oi", Text: "x"}); err != nil {
		t.Fatal(err)
	}
	srv.wait(t)
	if srv.auth != "" {
		t.Errorf("AUTH must not be sent without username, got %q", srv.auth)
	}
}

func TestSMTPSenderStartTLSRequired(t *testing.T) {
	srv := newFakeSMTP(t, false)
	st := testSettings(srv.port())
	st.Security = SecurityStartTLS
	err := NewSMTPSender().Send(context.Background(), st, Message{To: "a@example.com", Subject: "Oi", Text: "x"})
	if err == nil || !strings.Contains(err.Error(), "STARTTLS") {
		t.Fatalf("expected STARTTLS error, got %v", err)
	}
	srv.wait(t)
	if srv.from != "" {
		t.Error("message must not be sent without STARTTLS")
	}
}

func TestSMTPSenderDialFailure(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	port := ln.Addr().(*net.TCPAddr).Port
	_ = ln.Close()
	sender := &SMTPSender{DialTimeout: time.Second, Timeout: 2 * time.Second}
	err = sender.Send(context.Background(), testSettings(port), Message{To: "a@example.com", Subject: "Oi", Text: "x"})
	if err == nil || !strings.Contains(err.Error(), "127.0.0.1:"+strconv.Itoa(port)) {
		t.Fatalf("expected dial error, got %v", err)
	}
}

func TestSMTPSenderTimeout(t *testing.T) {
	// A server that accepts but never greets.
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	go func() {
		conn, err := ln.Accept()
		if err == nil {
			defer conn.Close()
			time.Sleep(3 * time.Second)
		}
	}()
	sender := &SMTPSender{DialTimeout: time.Second, Timeout: 200 * time.Millisecond}
	start := time.Now()
	err = sender.Send(context.Background(), testSettings(ln.Addr().(*net.TCPAddr).Port), Message{To: "a@example.com", Subject: "Oi", Text: "x"})
	if err == nil {
		t.Fatal("expected timeout error")
	}
	if time.Since(start) > 2*time.Second {
		t.Fatalf("timeout not enforced: %v", time.Since(start))
	}
}

func TestLogSender(t *testing.T) {
	var buf bytes.Buffer
	sender := NewLogSender(&buf)
	err := sender.Send(context.Background(), Settings{Password: "never-log-me"}, Message{
		To: "joao@example.com", Subject: "Código", Text: "Seu código é 123456.",
	})
	if err != nil {
		t.Fatal(err)
	}
	out := buf.String()
	for _, want := range []string{"Para: joao@example.com", "Assunto: Código", "Seu código é 123456."} {
		if !strings.Contains(out, want) {
			t.Errorf("log output missing %q:\n%s", want, out)
		}
	}
	if strings.Contains(out, "never-log-me") {
		t.Error("log sender must not print the SMTP password")
	}
	if err := sender.Send(context.Background(), Settings{}, Message{To: "a@example.com", Subject: "x\nBcc: y"}); !errors.Is(err, errHeaderInjection) {
		t.Errorf("expected header injection error, got %v", err)
	}
}

func TestCipherRoundTrip(t *testing.T) {
	c, err := NewCipher("", "jwt-secret")
	if err != nil {
		t.Fatal(err)
	}
	enc, err := c.Encrypt("app-password")
	if err != nil {
		t.Fatal(err)
	}
	if enc == "" || strings.Contains(enc, "app-password") {
		t.Fatalf("unexpected ciphertext %q", enc)
	}
	enc2, _ := c.Encrypt("app-password")
	if enc == enc2 {
		t.Error("nonce must be random")
	}
	plain, err := c.Decrypt(enc)
	if err != nil || plain != "app-password" {
		t.Fatalf("round trip: %q, %v", plain, err)
	}
	if e, _ := c.Encrypt(""); e != "" {
		t.Error("empty password must stay empty")
	}

	other, _ := NewCipher("explicit-key", "jwt-secret")
	if _, err := other.Decrypt(enc); err == nil {
		t.Error("a different key must not decrypt")
	}
	if _, err := c.Decrypt("not base64!"); err == nil {
		t.Error("malformed input must fail")
	}
}

// selfSignedTLS returns a server config for 127.0.0.1 and a pool trusting it.
func selfSignedTLS(t *testing.T) (*tls.Config, *x509.CertPool) {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(1),
		Subject:      pkix.Name{CommonName: "fake smtp"},
		NotBefore:    time.Now().Add(-time.Hour),
		NotAfter:     time.Now().Add(time.Hour),
		IPAddresses:  []net.IP{net.ParseIP("127.0.0.1")},
		KeyUsage:     x509.KeyUsageDigitalSignature,
		ExtKeyUsage:  []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	cert, err := x509.ParseCertificate(der)
	if err != nil {
		t.Fatal(err)
	}
	pool := x509.NewCertPool()
	pool.AddCert(cert)
	return &tls.Config{Certificates: []tls.Certificate{{Certificate: [][]byte{der}, PrivateKey: key}}}, pool
}

func authSettings(port int, security string) Settings {
	st := testSettings(port)
	st.Security = security
	st.Username = "mailer"
	st.Password = "s3cret"
	return st
}

var testMsg = Message{To: "a@example.com", Subject: "Oi", Text: "x"}

// With starttls the connection is upgraded before the credentials are sent.
func TestSMTPSenderStartTLSUpgradesBeforeAuth(t *testing.T) {
	serverTLS, pool := selfSignedTLS(t)
	srv := startFakeSMTP(t, &fakeSMTP{startTLS: true, tlsConfig: serverTLS}, false)
	sender := NewSMTPSender()
	sender.TLSConfig = &tls.Config{RootCAs: pool, MinVersion: tls.VersionTLS12}
	if err := sender.Send(context.Background(), authSettings(srv.port(), SecurityStartTLS), testMsg); err != nil {
		t.Fatalf("send: %v", err)
	}
	srv.wait(t)
	if srv.auth == "" || !srv.authOverTLS {
		t.Fatalf("AUTH must happen over TLS (auth=%q, tls=%v)", srv.auth, srv.authOverTLS)
	}
	if srv.data == "" {
		t.Fatal("message not delivered")
	}
	if !strings.EqualFold(srv.commands[1], "STARTTLS") {
		t.Errorf("STARTTLS must follow the first EHLO, commands: %v", srv.commands)
	}
}

// An untrusted certificate aborts the send before any credential is sent.
func TestSMTPSenderStartTLSVerifiesCertificate(t *testing.T) {
	serverTLS, _ := selfSignedTLS(t)
	srv := startFakeSMTP(t, &fakeSMTP{startTLS: true, tlsConfig: serverTLS}, false)
	err := NewSMTPSender().Send(context.Background(), authSettings(srv.port(), SecurityStartTLS), testMsg)
	if err == nil || !strings.Contains(err.Error(), "STARTTLS") {
		t.Fatalf("expected certificate error, got %v", err)
	}
	srv.wait(t)
	if srv.auth != "" || srv.from != "" {
		t.Fatalf("nothing may be sent after a failed handshake: auth=%q from=%q", srv.auth, srv.from)
	}
}

// The server must not be able to downgrade starttls by refusing the upgrade.
func TestSMTPSenderStartTLSRefusedByServer(t *testing.T) {
	srv := startFakeSMTP(t, &fakeSMTP{startTLS: true}, false) // advertises, then answers 454
	err := NewSMTPSender().Send(context.Background(), authSettings(srv.port(), SecurityStartTLS), testMsg)
	if err == nil {
		t.Fatal("expected an error when STARTTLS is refused")
	}
	srv.wait(t)
	if srv.auth != "" || srv.from != "" {
		t.Fatalf("nothing may be sent without TLS: auth=%q from=%q", srv.auth, srv.from)
	}
}

func TestSMTPSenderImplicitTLS(t *testing.T) {
	serverTLS, pool := selfSignedTLS(t)
	srv := startFakeSMTP(t, &fakeSMTP{tlsConfig: serverTLS}, true)
	sender := NewSMTPSender()
	sender.TLSConfig = &tls.Config{RootCAs: pool, MinVersion: tls.VersionTLS12}
	if err := sender.Send(context.Background(), authSettings(srv.port(), SecurityTLS), testMsg); err != nil {
		t.Fatalf("send: %v", err)
	}
	srv.wait(t)
	if !srv.authOverTLS || srv.data == "" {
		t.Fatalf("expected an authenticated delivery over TLS: tls=%v data=%q", srv.authOverTLS, srv.data)
	}

	// Without trusting the certificate the dial fails.
	srv = startFakeSMTP(t, &fakeSMTP{tlsConfig: serverTLS}, true)
	if err := NewSMTPSender().Send(context.Background(), authSettings(srv.port(), SecurityTLS), testMsg); err == nil {
		t.Fatal("expected certificate error")
	}
}

func TestSMTPSenderAuthErrors(t *testing.T) {
	// Credentials configured but the server offers no AUTH: fail, don't send
	// unauthenticated.
	srv := startFakeSMTP(t, &fakeSMTP{noAuth: true}, false)
	err := NewSMTPSender().Send(context.Background(), authSettings(srv.port(), SecurityNone), testMsg)
	if err == nil || !strings.Contains(err.Error(), "AUTH") {
		t.Fatalf("expected AUTH error, got %v", err)
	}
	srv.wait(t)
	if srv.from != "" {
		t.Fatal("message must not be sent unauthenticated")
	}

	// Rejected credentials.
	srv = startFakeSMTP(t, &fakeSMTP{authReply: "535 5.7.8 Authentication credentials invalid"}, false)
	err = NewSMTPSender().Send(context.Background(), authSettings(srv.port(), SecurityNone), testMsg)
	if err == nil || !strings.Contains(err.Error(), "535") {
		t.Fatalf("expected 535 error, got %v", err)
	}
	srv.wait(t)
	if srv.from != "" {
		t.Fatal("message must not be sent after AUTH failed")
	}
}

// Header injection is caught by validation, before any connection is made.
func TestSMTPSenderHeaderInjectionErrors(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	accepted := make(chan struct{}, 1)
	go func() {
		if conn, err := ln.Accept(); err == nil {
			accepted <- struct{}{}
			_ = conn.Close()
		}
	}()
	st := testSettings(ln.Addr().(*net.TCPAddr).Port)

	injection := map[string]func(*Settings, *Message){
		"subject":    func(_ *Settings, m *Message) { m.Subject = "Oi\r\nBcc: x@evil.test" },
		"subject lf": func(_ *Settings, m *Message) { m.Subject = "Oi\nBcc: x@evil.test" },
		"to":         func(_ *Settings, m *Message) { m.To = "a@example.com\r\nBcc: x@evil.test" },
		"from":       func(s *Settings, _ *Message) { s.FromEmail = "no-reply@mdca.test\nBcc: x@evil.test" },
		"from name":  func(s *Settings, _ *Message) { s.FromName = "MDCA\r\nBcc: x@evil.test" },
		"host":       func(s *Settings, _ *Message) { s.Host = "127.0.0.1\r\nRSET" },
		"username":   func(s *Settings, _ *Message) { s.Username = "mailer\r\nRSET" },
	}
	for name, mutate := range injection {
		s, m := st, testMsg
		mutate(&s, &m)
		if err := NewSMTPSender().Send(context.Background(), s, m); !errors.Is(err, errHeaderInjection) {
			t.Errorf("%s: expected header injection error, got %v", name, err)
		}
	}
	invalid := map[string]func(*Settings, *Message){
		"to name":   func(_ *Settings, m *Message) { m.To = "Eve <a@example.com>" },
		"bad to":    func(_ *Settings, m *Message) { m.To = "not-an-email" },
		"two to":    func(_ *Settings, m *Message) { m.To = "a@example.com, b@example.com" },
		"from name": func(s *Settings, _ *Message) { s.FromEmail = "Eve <no-reply@mdca.test>" },
	}
	for name, mutate := range invalid {
		s, m := st, testMsg
		mutate(&s, &m)
		if err := NewSMTPSender().Send(context.Background(), s, m); err == nil || !strings.Contains(err.Error(), "invalid") {
			t.Errorf("%s: expected invalid address error, got %v", name, err)
		}
	}
	for name, s := range map[string]Settings{
		"bad security": func() Settings { s := st; s.Security = "ssl"; return s }(),
		"no port":      func() Settings { s := st; s.Port = 0; return s }(),
		"no host":      func() Settings { s := st; s.Host = ""; return s }(),
	} {
		if err := NewSMTPSender().Send(context.Background(), s, testMsg); err == nil {
			t.Errorf("%s: expected error", name)
		}
	}
	select {
	case <-accepted:
		t.Fatal("no connection may be opened for invalid input")
	default:
	}
}

// insecurePlainAuth never answers a server challenge.
func TestInsecurePlainAuthRejectsChallenge(t *testing.T) {
	a := insecurePlainAuth{username: "u", password: "p"}
	if _, err := a.Next([]byte("x"), true); err == nil {
		t.Fatal("expected error on unexpected challenge")
	}
	if out, err := a.Next(nil, false); err != nil || out != nil {
		t.Fatalf("got %q, %v", out, err)
	}
}
