// Package captcha implements the classic ALTCHA proof-of-work protocol
// (https://altcha.org) with the standard library only.
//
// The server issues a challenge: a random salt (carrying its expiry), the
// SHA-256 of salt+secretNumber and an HMAC signature of that hash. The client
// brute-forces the number in [0, maxnumber] and sends back a base64 JSON
// payload, which Verify checks. A solved challenge is accepted only once.
//
// The signature covers only the hash of salt and number concatenated, so a
// payload could move digits between the end of the salt (the expiry) and the
// number without changing the hash. Verify therefore accepts only salts in
// the exact format the server issues, numbers in [0, maxnumber] and expiries
// no later than now+TTL (plus MaxClockSkew): any such shift yields an expiry
// that is either in the past or too far in the future.
package captcha

import (
	"container/heap"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"math/big"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	Algorithm        = "SHA-256"
	DefaultMaxNumber = 100000
	DefaultTTL       = 5 * time.Minute
	// MaxClockSkew is how far past now+TTL an expiry may lie (clock
	// differences between instances sharing the secret).
	MaxClockSkew = time.Minute

	saltRandomBytes = 12
)

// saltFormat is the only salt Verify accepts: what NewChallenge issues.
var saltFormat = regexp.MustCompile(`^[0-9a-f]{24}\?expires=([1-9][0-9]{0,18})$`)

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
	used map[string]time.Time // challenge -> expiry, for O(1) replay checks
	// byExpiry orders the used challenges by expiry so expired ones are
	// evicted without scanning: the map never outgrows the challenges
	// accepted within one TTL (+ MaxClockSkew).
	byExpiry expiryHeap
}

type usedEntry struct {
	challenge string
	expires   time.Time
}

type expiryHeap []usedEntry

func (h expiryHeap) Len() int           { return len(h) }
func (h expiryHeap) Less(i, j int) bool { return h[i].expires.Before(h[j].expires) }
func (h expiryHeap) Swap(i, j int)      { h[i], h[j] = h[j], h[i] }
func (h *expiryHeap) Push(x any)        { *h = append(*h, x.(usedEntry)) }
func (h *expiryHeap) Pop() any {
	old := *h
	e := old[len(old)-1]
	*h = old[:len(old)-1]
	return e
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
	saltBytes := make([]byte, saltRandomBytes)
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
	if p.Algorithm != Algorithm || p.Challenge == "" || p.Number < 0 || p.Number > s.maxNumber {
		return ErrInvalid
	}
	expires, ok := saltExpiry(p.Salt)
	now := s.now()
	if !ok || !now.Before(expires) || expires.After(now.Add(s.ttl+MaxClockSkew)) {
		return ErrInvalid
	}
	if !hmac.Equal([]byte(p.Signature), []byte(s.sign(p.Challenge))) {
		return ErrInvalid
	}
	if !hmac.Equal([]byte(p.Challenge), []byte(HashSolution(p.Salt, p.Number))) {
		return ErrInvalid
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	for len(s.byExpiry) > 0 && !now.Before(s.byExpiry[0].expires) {
		delete(s.used, heap.Pop(&s.byExpiry).(usedEntry).challenge)
	}
	if _, replayed := s.used[p.Challenge]; replayed {
		return ErrInvalid
	}
	s.used[p.Challenge] = expires
	heap.Push(&s.byExpiry, usedEntry{challenge: p.Challenge, expires: expires})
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

// saltExpiry returns the expiry of a salt in the exact format NewChallenge
// issues (24 hex characters, then "?expires=" and the Unix time).
func saltExpiry(salt string) (time.Time, bool) {
	m := saltFormat.FindStringSubmatch(salt)
	if m == nil {
		return time.Time{}, false
	}
	unix, err := strconv.ParseInt(m[1], 10, 64)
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
