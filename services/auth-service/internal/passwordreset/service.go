// Package passwordreset implements "forgot my password": an e-mailed one-time
// code (OTP) is exchanged for a short-lived reset token, which sets a new
// password.
package passwordreset

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"math/big"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/apperr"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/captcha"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/mail"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/golang-jwt/jwt/v5"
	"github.com/uptrace/bun"
	"golang.org/x/crypto/bcrypt"
)

const (
	CodeTTL          = 10 * time.Minute
	TokenTTL         = 10 * time.Minute
	MaxAttempts      = 5
	SendCountResetAt = 24 * time.Hour
	MinPasswordLen   = 6
	MaxPasswordLen   = 72 // bcrypt's limit, in bytes

	TokenType = "password_reset"

	MsgRequested      = "Se o e-mail estiver cadastrado, enviaremos um código de verificação."
	MsgThrottled      = "Aguarde antes de solicitar um novo código."
	MsgInvalidEmail   = "Informe um e-mail válido."
	MsgInvalidCode    = "Código inválido ou expirado."
	MsgInvalidToken   = "Solicitação de redefinição inválida ou expirada. Solicite um novo código."
	MsgInvalidCaptcha = "Captcha inválido ou expirado."
	MsgShortPassword  = "Senha deve ter pelo menos 6 caracteres."
	MsgLongPassword   = "Senha deve ter no máximo 72 bytes."
	MsgPasswordReset  = "Senha redefinida com sucesso."
)

// Cooldown is the wait before the next send after the n-th send in the
// current 24h window: 1 min, 5 min, 15 min, 30 min, then 1 h.
func Cooldown(n int) time.Duration {
	switch {
	case n <= 0:
		return 0
	case n == 1:
		return time.Minute
	case n == 2:
		return 5 * time.Minute
	case n == 3:
		return 15 * time.Minute
	case n == 4:
		return 30 * time.Minute
	default:
		return time.Hour
	}
}

// ThrottleError means the e-mail must wait RetryAfter seconds.
type ThrottleError struct {
	RetryAfter int
}

func (e *ThrottleError) Error() string { return MsgThrottled }

// Users is the part of user.Repository the flow needs.
type Users interface {
	GetByID(ctx context.Context, id int64) (*user.User, error)
	GetByEmailInsensitive(ctx context.Context, email string) (*user.User, error)
	SetPassword(ctx context.Context, db bun.IDB, id int64, passwordHash string) (bool, error)
}

// Captcha issues and verifies proof-of-work challenges.
type Captcha interface {
	NewChallenge() (captcha.Challenge, error)
	Verify(payload string) error
}

// MessageSender delivers an e-mail (mail.Mailer in production).
type MessageSender interface {
	Send(ctx context.Context, msg mail.Message) error
}

type Service struct {
	store   Store
	users   Users
	captcha Captcha
	mailer  MessageSender

	secret  []byte
	codeKey []byte

	now         func() time.Time
	sendTimeout time.Duration
	sending     sync.WaitGroup
}

func NewService(store Store, users Users, captcha Captcha, mailer MessageSender, jwtSecret string) *Service {
	codeKey := sha256.Sum256([]byte("password-reset-otp:" + jwtSecret))
	return &Service{
		store:       store,
		users:       users,
		captcha:     captcha,
		mailer:      mailer,
		secret:      []byte(jwtSecret),
		codeKey:     codeKey[:],
		now:         time.Now,
		sendTimeout: time.Minute,
	}
}

// Wait blocks until the e-mails being sent in the background are done.
func (s *Service) Wait() { s.sending.Wait() }

func (s *Service) Challenge() (captcha.Challenge, error) {
	return s.captcha.NewChallenge()
}

type RequestResult struct {
	Message           string `json:"message" example:"Se o e-mail estiver cadastrado, enviaremos um código de verificação."`
	RetryAfterSeconds int    `json:"retry_after_seconds" example:"60"`
}

// Request sends a code to email when it belongs to an active user. The answer
// is the same whether or not the e-mail is registered.
func (s *Service) Request(ctx context.Context, email, altcha string) (RequestResult, error) {
	norm := normalizeEmail(email)
	if norm == "" || len(norm) > 255 || !mail.ValidAddress(norm) {
		return RequestResult{}, apperr.InvalidInput(MsgInvalidEmail)
	}
	if err := s.captcha.Verify(altcha); err != nil {
		return RequestResult{}, apperr.InvalidInput(MsgInvalidCaptcha)
	}

	u, err := s.users.GetByEmailInsensitive(ctx, norm)
	if err != nil {
		return RequestResult{}, err
	}
	eligible := u != nil && u.Status == "active"
	code, err := generateCode()
	if err != nil {
		return RequestResult{}, err
	}

	var retryAfter int
	err = s.store.Mutate(ctx, norm, func(_ bun.IDB, rec *Record) error {
		now := s.now()
		if rec.LastSentAt != nil && now.Sub(*rec.LastSentAt) >= SendCountResetAt {
			rec.SendCount = 0
		}
		if rec.SendCount > 0 && rec.LastSentAt != nil {
			next := rec.LastSentAt.Add(Cooldown(rec.SendCount))
			if now.Before(next) {
				return &ThrottleError{RetryAfter: ceilSeconds(next.Sub(now))}
			}
		}

		rec.SendCount++
		rec.LastSentAt = &now
		rec.Attempts = 0
		rec.ResetTokenID = nil
		rec.UserID, rec.CodeHash, rec.CodeExpiresAt = nil, nil, nil
		if eligible {
			hash := s.hashCode(norm, code)
			expires := now.Add(CodeTTL)
			rec.UserID = &u.ID
			rec.CodeHash = &hash
			rec.CodeExpiresAt = &expires
		}
		retryAfter = ceilSeconds(Cooldown(rec.SendCount))
		return nil
	})
	if err != nil {
		return RequestResult{}, err
	}

	if eligible {
		s.sendAsync(u, code)
	}
	return RequestResult{Message: MsgRequested, RetryAfterSeconds: retryAfter}, nil
}

func (s *Service) sendAsync(u *user.User, code string) {
	msg := mail.Message{
		To:      u.Email,
		Subject: "Código para redefinir sua senha",
		Text:    codeEmailText(u.Username, code),
	}
	userID := u.ID
	s.sending.Add(1)
	go func() {
		defer s.sending.Done()
		ctx, cancel := context.WithTimeout(context.Background(), s.sendTimeout)
		defer cancel()
		if err := s.mailer.Send(ctx, msg); err != nil {
			log.Printf("password reset: sending the code to user %d failed: %v", userID, err)
		}
	}()
}

func codeEmailText(username, code string) string {
	greeting := "Olá!"
	if name := strings.TrimSpace(username); name != "" {
		greeting = "Olá, " + name + "!"
	}
	return greeting + "\n\n" +
		"Recebemos uma solicitação para redefinir a senha da sua conta no MDCA.\n\n" +
		"Seu código de verificação é: " + code + "\n\n" +
		"O código é válido por 10 minutos e só pode ser usado uma vez.\n\n" +
		"Se você não solicitou a redefinição de senha, ignore este e-mail: sua senha atual continua a mesma.\n"
}

type VerifyResult struct {
	ResetToken string `json:"reset_token" example:"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"`
	ExpiresIn  int    `json:"expires_in" example:"600"`
}

// Verify exchanges a valid code for a single-use reset token. Five wrong
// attempts invalidate the code.
func (s *Service) Verify(ctx context.Context, email, code string) (VerifyResult, error) {
	norm := normalizeEmail(email)
	code = strings.TrimSpace(code)
	if norm == "" || code == "" {
		return VerifyResult{}, apperr.InvalidInput(MsgInvalidCode)
	}

	var (
		token   string
		outcome error
	)
	err := s.store.Mutate(ctx, norm, func(_ bun.IDB, rec *Record) error {
		now := s.now()
		if rec.CodeHash == nil || rec.UserID == nil || rec.CodeExpiresAt == nil ||
			!now.Before(*rec.CodeExpiresAt) || rec.Attempts >= MaxAttempts {
			return apperr.InvalidInput(MsgInvalidCode)
		}
		if !hmac.Equal([]byte(*rec.CodeHash), []byte(s.hashCode(norm, code))) {
			rec.Attempts++
			if rec.Attempts >= MaxAttempts {
				rec.CodeHash, rec.CodeExpiresAt = nil, nil
			}
			outcome = apperr.InvalidInput(MsgInvalidCode)
			return nil // persist the attempt count
		}

		jti, err := randomHex(16)
		if err != nil {
			return err
		}
		token, err = s.createToken(*rec.UserID, jti, now)
		if err != nil {
			return err
		}
		rec.CodeHash, rec.CodeExpiresAt = nil, nil
		rec.Attempts = 0
		rec.ResetTokenID = &jti
		return nil
	})
	if err != nil {
		return VerifyResult{}, err
	}
	if outcome != nil {
		return VerifyResult{}, outcome
	}
	return VerifyResult{ResetToken: token, ExpiresIn: int(TokenTTL / time.Second)}, nil
}

// Confirm sets the new password with a reset token from Verify. The token is
// single-use and the user's refresh token is revoked; access tokens already
// issued stay valid until they expire (ACCESS_TOKEN_EXPIRES).
func (s *Service) Confirm(ctx context.Context, resetToken, password string) error {
	if len(password) < MinPasswordLen {
		return apperr.InvalidInput(MsgShortPassword)
	}
	if len(password) > MaxPasswordLen {
		return apperr.InvalidInput(MsgLongPassword)
	}
	userID, jti, err := s.parseToken(resetToken)
	if err != nil {
		return apperr.InvalidInput(MsgInvalidToken)
	}

	u, err := s.users.GetByID(ctx, userID)
	if err != nil {
		return err
	}
	if u == nil || u.Status != "active" {
		return apperr.InvalidInput(MsgInvalidToken)
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	// The password is written through the transaction that holds the reset
	// row: the new password and the consumed token commit (or roll back)
	// together. The write touches only password_hash and refresh_token, and
	// only while the user is still active, so concurrent changes such as a
	// ban are neither undone nor bypassed.
	return s.store.Mutate(ctx, normalizeEmail(u.Email), func(tx bun.IDB, rec *Record) error {
		if rec.ResetTokenID == nil || !hmac.Equal([]byte(*rec.ResetTokenID), []byte(jti)) ||
			rec.UserID == nil || *rec.UserID != u.ID {
			return apperr.InvalidInput(MsgInvalidToken)
		}
		updated, err := s.users.SetPassword(ctx, tx, u.ID, string(hash))
		if err != nil {
			return err
		}
		if !updated {
			return apperr.InvalidInput(MsgInvalidToken)
		}
		rec.CodeHash, rec.CodeExpiresAt, rec.ResetTokenID = nil, nil, nil
		rec.Attempts = 0
		return nil
	})
}

type resetClaims struct {
	Type string `json:"type"`
	jwt.RegisteredClaims
}

func (s *Service) createToken(userID int64, jti string, now time.Time) (string, error) {
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, resetClaims{
		Type: TokenType,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   strconv.FormatInt(userID, 10),
			ID:        jti,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(TokenTTL)),
		},
	})
	return token.SignedString(s.secret)
}

func (s *Service) parseToken(raw string) (int64, string, error) {
	claims := &resetClaims{}
	_, err := jwt.ParseWithClaims(strings.TrimSpace(raw), claims, func(*jwt.Token) (any, error) {
		return s.secret, nil
	},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithTimeFunc(s.now),
		jwt.WithExpirationRequired(),
	)
	if err != nil {
		return 0, "", err
	}
	if claims.Type != TokenType || claims.ID == "" {
		return 0, "", errors.New("not a password reset token")
	}
	id, err := strconv.ParseInt(claims.Subject, 10, 64)
	if err != nil {
		return 0, "", err
	}
	return id, claims.ID, nil
}

func (s *Service) hashCode(email, code string) string {
	mac := hmac.New(sha256.New, s.codeKey)
	mac.Write([]byte(email + ":" + code))
	return hex.EncodeToString(mac.Sum(nil))
}

func normalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

// generateCode returns a uniformly random 6-digit code, zero-padded.
func generateCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

func randomHex(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func ceilSeconds(d time.Duration) int {
	return int((d + time.Second - 1) / time.Second)
}
