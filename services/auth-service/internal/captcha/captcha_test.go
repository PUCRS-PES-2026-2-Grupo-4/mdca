package captcha

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"
)

type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *clock) Advance(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

func newTestService(c *clock) *Service {
	return New("test_secret", Options{MaxNumber: 50, Now: c.Now})
}

func solve(t *testing.T, s *Service) (Challenge, string) {
	t.Helper()
	ch, err := s.NewChallenge()
	if err != nil {
		t.Fatal(err)
	}
	encoded, ok := Solve(ch)
	if !ok {
		t.Fatal("challenge has no solution")
	}
	return ch, encoded
}

func TestChallengeShape(t *testing.T) {
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newTestService(c)
	ch, err := s.NewChallenge()
	if err != nil {
		t.Fatal(err)
	}
	if ch.Algorithm != "SHA-256" || ch.MaxNumber != 50 || len(ch.Challenge) != 64 || len(ch.Signature) != 64 {
		t.Fatalf("unexpected challenge: %+v", ch)
	}
	exp, ok := saltExpiry(ch.Salt)
	if !ok || !exp.Equal(c.Now().Add(5*time.Minute)) {
		t.Fatalf("salt %q: expiry %v, ok %v", ch.Salt, exp, ok)
	}
	if New("test_secret", Options{}).maxNumber != DefaultMaxNumber {
		t.Fatal("expected default max number")
	}
}

func TestVerifySuccessAndReplay(t *testing.T) {
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newTestService(c)
	_, encoded := solve(t, s)

	if err := s.Verify(encoded); err != nil {
		t.Fatalf("valid payload rejected: %v", err)
	}
	if err := s.Verify(encoded); !errors.Is(err, ErrInvalid) {
		t.Fatalf("replayed payload accepted: %v", err)
	}
}

func TestVerifyExpired(t *testing.T) {
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newTestService(c)
	_, encoded := solve(t, s)
	c.Advance(5 * time.Minute)
	if err := s.Verify(encoded); !errors.Is(err, ErrInvalid) {
		t.Fatalf("expired payload accepted: %v", err)
	}
}

func TestVerifyRejectsTampering(t *testing.T) {
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newTestService(c)
	ch, encoded := solve(t, s)

	raw, _ := base64.StdEncoding.DecodeString(encoded)
	var good payload
	if err := json.Unmarshal(raw, &good); err != nil {
		t.Fatal(err)
	}
	encode := func(p payload) string {
		b, _ := json.Marshal(p)
		return base64.StdEncoding.EncodeToString(b)
	}

	wrongNumber := good
	wrongNumber.Number = (good.Number + 1) % (ch.MaxNumber + 1)
	wrongAlg := good
	wrongAlg.Algorithm = "SHA-1"
	wrongSig := good
	wrongSig.Signature = New("other_secret", Options{}).sign(good.Challenge)
	// A forged challenge with a consistent hash but no valid signature.
	forged := good
	forged.Salt = "00?expires=9999999999"
	forged.Number = 1
	forged.Challenge = HashSolution(forged.Salt, 1)
	noExpiry := good
	noExpiry.Salt = "abc"
	noExpiry.Challenge = HashSolution(noExpiry.Salt, good.Number)
	noExpiry.Signature = s.sign(noExpiry.Challenge)

	cases := map[string]string{
		"empty":         "",
		"not base64":    "%%%",
		"not json":      base64.StdEncoding.EncodeToString([]byte("nope")),
		"wrong number":  encode(wrongNumber),
		"wrong alg":     encode(wrongAlg),
		"wrong sig":     encode(wrongSig),
		"forged":        encode(forged),
		"salt w/o exp":  encode(noExpiry),
		"missing field": base64.StdEncoding.EncodeToString([]byte(`{"algorithm":"SHA-256"}`)),
	}
	for name, p := range cases {
		if err := s.Verify(p); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s: expected ErrInvalid, got %v", name, err)
		}
	}
	// The untouched payload is still accepted (failed attempts don't burn it).
	if err := s.Verify(encoded); err != nil {
		t.Fatalf("valid payload rejected: %v", err)
	}
}

func TestVerifyIgnoresExtraFieldsAndSweepsUsed(t *testing.T) {
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newTestService(c)
	_, encoded := solve(t, s)
	raw, _ := base64.StdEncoding.DecodeString(encoded)
	var m map[string]any
	_ = json.Unmarshal(raw, &m)
	m["took"] = 12
	b, _ := json.Marshal(m)
	if err := s.Verify(base64.StdEncoding.EncodeToString(b)); err != nil {
		t.Fatalf("payload with extra fields rejected: %v", err)
	}
	if len(s.used) != 1 {
		t.Fatalf("expected 1 used challenge, got %d", len(s.used))
	}
	c.Advance(6 * time.Minute)
	_, next := solve(t, s)
	if err := s.Verify(next); err != nil {
		t.Fatal(err)
	}
	if len(s.used) != 1 {
		t.Fatalf("expired entries were not swept: %d", len(s.used))
	}
}

func TestVerifyValidJustBeforeExpiry(t *testing.T) {
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newTestService(c)
	_, encoded := solve(t, s)
	c.Advance(DefaultTTL - time.Second)
	if err := s.Verify(encoded); err != nil {
		t.Fatalf("payload 1s before expiry rejected: %v", err)
	}
}

// Every accepted base64 flavour of a used payload is still a replay.
func TestVerifyReplayWithOtherEncoding(t *testing.T) {
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newTestService(c)
	_, encoded := solve(t, s)
	raw, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.Verify(base64.RawURLEncoding.EncodeToString(raw)); err != nil {
		t.Fatalf("raw URL encoding rejected: %v", err)
	}
	for name, enc := range map[string]*base64.Encoding{
		"std": base64.StdEncoding, "raw std": base64.RawStdEncoding, "url": base64.URLEncoding, "raw url": base64.RawURLEncoding,
	} {
		if err := s.Verify("  " + enc.EncodeToString(raw) + "\n"); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s replay accepted: %v", name, err)
		}
	}
}

// The expiry lives in the salt, which is bound by the signed hash: it cannot
// be extended, and negative numbers are rejected.
func TestVerifyRejectsExtendedExpiryAndNegativeNumber(t *testing.T) {
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newTestService(c)
	_, encoded := solve(t, s)
	raw, _ := base64.StdEncoding.DecodeString(encoded)
	var good payload
	if err := json.Unmarshal(raw, &good); err != nil {
		t.Fatal(err)
	}
	encode := func(p payload) string {
		b, _ := json.Marshal(p)
		return base64.StdEncoding.EncodeToString(b)
	}
	extended := good
	extended.Salt = strings.SplitN(good.Salt, "?", 2)[0] + "?expires=9999999999"
	negative := good
	negative.Number = -1
	negative.Challenge = HashSolution(good.Salt, -1)
	negative.Signature = s.sign(negative.Challenge)

	c.Advance(DefaultTTL) // the original is now expired
	for name, p := range map[string]payload{"extended expiry": extended, "negative number": negative} {
		if err := s.Verify(encode(p)); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s accepted: %v", name, err)
		}
	}
}

// Concurrent submissions of one solution: exactly one is accepted.
func TestVerifyConcurrentReplay(t *testing.T) {
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	s := newTestService(c)
	_, encoded := solve(t, s)
	const n = 20
	var (
		wg sync.WaitGroup
		mu sync.Mutex
		ok int
	)
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if s.Verify(encoded) == nil {
				mu.Lock()
				ok++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	if ok != 1 {
		t.Fatalf("expected exactly one accepted submission, got %d", ok)
	}
}

// A challenge signed by another deployment (different secret) is rejected
// even when solved correctly.
func TestVerifyRejectsOtherServerChallenge(t *testing.T) {
	c := &clock{t: time.Unix(1_800_000_000, 0)}
	other := New("other_secret", Options{MaxNumber: 50, Now: c.Now})
	_, encoded := solve(t, other)
	if err := newTestService(c).Verify(encoded); !errors.Is(err, ErrInvalid) {
		t.Fatalf("foreign challenge accepted: %v", err)
	}
}
