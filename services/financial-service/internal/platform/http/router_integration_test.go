package http

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"regexp"
	"testing"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/auth"
	"github.com/gin-gonic/gin"
)

// fakeVerifier accepts any bearer token as an active admin, so the test
// exercises the routes behind auth.Middleware without an auth-service.
type fakeVerifier struct{}

func (fakeVerifier) Verify(context.Context, string) (auth.User, error) {
	return auth.User{ID: 1, Username: "admin", Roles: []string{auth.RoleAdmin}, Status: "active"}, nil
}

func authedGet(path string) *http.Request {
	req := httptest.NewRequest(http.MethodGet, path, nil)
	req.Header.Set("Authorization", "Bearer test")
	return req
}

// TestNewRouterRegistersEverything builds the full production router (nil DB —
// these routes never query it —, a fake auth verifier, no object store and an
// unreachable management-service). It
// guards two things: every handler mounts without a gin route-conflict panic,
// and the outage contract from docs/plans/financeiro-api.md holds — /today
// answers from the local clock while /projects answers 502.
func TestNewRouterRegistersEverything(t *testing.T) {
	gin.SetMode(gin.TestMode)
	handler := NewRouter(nil, fakeVerifier{}, "http://127.0.0.1:1", nil)

	tests := []struct {
		name string
		path string
		want int
	}{
		{name: "health", path: "/health", want: http.StatusOK},
		{name: "today without management", path: "/api/v1/today", want: http.StatusOK},
		{name: "projects outage is 502", path: "/api/v1/projects", want: http.StatusBadGateway},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, authedGet(tt.path))
			if rec.Code != tt.want {
				t.Fatalf("GET %s = %d, want %d (body %s)", tt.path, rec.Code, tt.want, rec.Body.String())
			}
		})
	}

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, authedGet("/api/v1/today"))
	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("today body is not JSON: %v", err)
	}
	if !regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`).MatchString(body["today"]) {
		t.Errorf("today = %q, want yyyy-mm-dd", body["today"])
	}
}
