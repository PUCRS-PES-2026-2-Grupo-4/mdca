package http

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"regexp"
	"testing"

	"github.com/gin-gonic/gin"
)

// TestNewRouterRegistersEverything builds the full production router (nil DB —
// these routes never query it — and an unreachable management-service). It
// guards two things: every handler mounts without a gin route-conflict panic,
// and the outage contract from docs/plans/financeiro-api.md holds — /today
// answers from the local clock while /projects answers 502.
func TestNewRouterRegistersEverything(t *testing.T) {
	gin.SetMode(gin.TestMode)
	handler := NewRouter(nil, "http://127.0.0.1:1")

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
			handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tt.path, nil))
			if rec.Code != tt.want {
				t.Fatalf("GET %s = %d, want %d (body %s)", tt.path, rec.Code, tt.want, rec.Body.String())
			}
		})
	}

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/today", nil))
	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("today body is not JSON: %v", err)
	}
	if !regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`).MatchString(body["today"]) {
		t.Errorf("today = %q, want yyyy-mm-dd", body["today"])
	}
}
