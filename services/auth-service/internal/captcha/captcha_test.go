package captcha

import (
	"encoding/base64"
	"encoding/json"
	"errors"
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
