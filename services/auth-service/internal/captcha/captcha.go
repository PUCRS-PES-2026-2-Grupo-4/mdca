// Package captcha implements the classic ALTCHA proof-of-work protocol
// (https://altcha.org) with the standard library only.
//
// The server issues a challenge: a random salt (carrying its expiry), the
// SHA-256 of salt+secretNumber and an HMAC signature of that hash. The client
// brute-forces the number in [0, maxnumber] and sends back a base64 JSON
// payload, which Verify checks. A solved challenge is accepted only once.
package captcha

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"math/big"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	Algorithm        = "SHA-256"
	DefaultMaxNumber = 100000
	DefaultTTL       = 5 * time.Minute
)

// ErrInvalid is returned for any payload that does not prove a fresh,
// unused, server-issued challenge.
var ErrInvalid = errors.New("captcha: invalid or expired payload")

// Challenge is the JSON the ALTCHA widget fetches.
type Challenge struct {
	Algorithm string `json:"algorithm" example:"SHA-256"`
	Challenge string `json:"challenge" example:"4e1f6c..."`
	MaxNumber int64  `json:"maxnumber" example:"100000"`
	Salt      string `json:"salt" example:"9a1b2c3d4e5f60718293a4b5c6d7e8f9?expires=1764160000"`
	Signature string `json:"signature" example:"d2b7a1..."`
}

// payload is what the widget submits (base64 encoded). Extra fields such as
// "took" are ignored.
type payload struct {
	Algorithm string `json:"algorithm"`
	Challenge string `json:"challenge"`
	Number    int64  `json:"number"`
	Salt      string `json:"salt"`
	Signature string `json:"signature"`
}

type Options struct {
	// MaxNumber is the upper bound of the secret number (default 100000).
	MaxNumber int64
	// TTL is how long a challenge stays valid (default 5 minutes).
	TTL time.Duration
	// Now is the clock (default time.Now).
	Now func() time.Time
}

type Service struct {
	key       []byte
	maxNumber int64
	ttl       time.Duration
	now       func() time.Time

	mu   sync.Mutex
	used map[string]time.Time // challenge -> expiry
}

// New derives the HMAC key from the service secret (JWT_SECRET).
func New(secret string, opts Options) *Service {
	key := sha256.Sum256([]byte("altcha:" + secret))
	s := &Service{
		key:       key[:],
		maxNumber: opts.MaxNumber,
		ttl:       opts.TTL,
		now:       opts.Now,
		used:      map[string]time.Time{},
	}
	if s.maxNumber <= 0 {
		s.maxNumber = DefaultMaxNumber
	}
	if s.ttl <= 0 {
		s.ttl = DefaultTTL
	}
	if s.now == nil {
		s.now = time.Now
	}
	return s
}

// NewChallenge issues a signed challenge that expires after the TTL.
func (s *Service) NewChallenge() (Challenge, error) {
	saltBytes := make([]byte, 12)
	if _, err := rand.Read(saltBytes); err != nil {
		return Challenge{}, err
	}
	n, err := rand.Int(rand.Reader, big.NewInt(s.maxNumber+1))
	if err != nil {
		return Challenge{}, err
	}
	expires := s.now().Add(s.ttl).Unix()
	salt := hex.EncodeToString(saltBytes) + "?expires=" + strconv.FormatInt(expires, 10)
	challenge := HashSolution(salt, n.Int64())
	return Challenge{
		Algorithm: Algorithm,
		Challenge: challenge,
		MaxNumber: s.maxNumber,
		Salt:      salt,
		Signature: s.sign(challenge),
	}, nil
}

// Verify checks a base64 payload from the widget and marks it as used.
func (s *Service) Verify(encoded string) error {
	encoded = strings.TrimSpace(encoded)
	if encoded == "" {
		return ErrInvalid
	}
	raw, err := decodeBase64(encoded)
	if err != nil {
		return ErrInvalid
	}
	var p payload
	if err := json.Unmarshal(raw, &p); err != nil {
		return ErrInvalid
	}
	if p.Algorithm != Algorithm || p.Number < 0 || p.Challenge == "" {
		return ErrInvalid
	}
	if !hmac.Equal([]byte(p.Signature), []byte(s.sign(p.Challenge))) {
		return ErrInvalid
	}
	if !hmac.Equal([]byte(p.Challenge), []byte(HashSolution(p.Salt, p.Number))) {
		return ErrInvalid
	}
	expires, ok := saltExpiry(p.Salt)
	now := s.now()
	if !ok || !now.Before(expires) {
		return ErrInvalid
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	for challenge, exp := range s.used {
		if !now.Before(exp) {
			delete(s.used, challenge)
		}
	}
	if _, replayed := s.used[p.Challenge]; replayed {
		return ErrInvalid
	}
	s.used[p.Challenge] = expires
	return nil
}

// HashSolution is hex(sha256(salt + number)), the ALTCHA challenge value.
func HashSolution(salt string, number int64) string {
	sum := sha256.Sum256([]byte(salt + strconv.FormatInt(number, 10)))
	return hex.EncodeToString(sum[:])
}

func (s *Service) sign(challenge string) string {
	mac := hmac.New(sha256.New, s.key)
	mac.Write([]byte(challenge))
	return hex.EncodeToString(mac.Sum(nil))
}

func saltExpiry(salt string) (time.Time, bool) {
	_, query, found := strings.Cut(salt, "?")
	if !found {
		return time.Time{}, false
	}
	values, err := url.ParseQuery(query)
	if err != nil {
		return time.Time{}, false
	}
	unix, err := strconv.ParseInt(values.Get("expires"), 10, 64)
	if err != nil {
		return time.Time{}, false
	}
	return time.Unix(unix, 0), true
}

func decodeBase64(s string) ([]byte, error) {
	for _, enc := range []*base64.Encoding{base64.StdEncoding, base64.RawStdEncoding, base64.URLEncoding, base64.RawURLEncoding} {
		if raw, err := enc.DecodeString(s); err == nil {
			return raw, nil
		}
	}
	return nil, ErrInvalid
}

// Solve brute-forces a challenge like the ALTCHA widget does and returns the
// base64 payload to submit. It exists for tests and tooling.
func Solve(ch Challenge) (string, bool) {
	for n := int64(0); n <= ch.MaxNumber; n++ {
		if HashSolution(ch.Salt, n) != ch.Challenge {
			continue
		}
		raw, err := json.Marshal(payload{
			Algorithm: ch.Algorithm,
			Challenge: ch.Challenge,
			Number:    n,
			Salt:      ch.Salt,
			Signature: ch.Signature,
		})
		if err != nil {
			return "", false
		}
		return base64.StdEncoding.EncodeToString(raw), true
	}
	return "", false
}
