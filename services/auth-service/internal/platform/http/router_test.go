package http

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/config"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/database"
	"github.com/gin-gonic/gin"
)

// The router wires the password reset and SMTP settings routes. None of the
// requests below reach the database (it is never dialled).
func TestNewRouterWiresPasswordResetAndSettings(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, err := database.Open("postgres://nobody@127.0.0.1:1/none?sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	handler, waitBackground, err := NewRouter(config.Config{JWTSecret: "secret", MailDriver: config.MailDriverLog}, db)
	if err != nil {
		t.Fatal(err)
	}

	cases := []struct {
		method, path string
		want         int
	}{
		{http.MethodGet, "/health", http.StatusOK},
		{http.MethodGet, "/api/v1/password-reset/challenge", http.StatusOK},
		{http.MethodPost, "/api/v1/password-reset/request", http.StatusBadRequest},
		{http.MethodPost, "/api/v1/password-reset/verify", http.StatusBadRequest},
		{http.MethodPost, "/api/v1/password-reset/confirm", http.StatusBadRequest},
		{http.MethodGet, "/api/v1/settings/smtp", http.StatusUnauthorized},
		{http.MethodPut, "/api/v1/settings/smtp", http.StatusUnauthorized},
		{http.MethodPost, "/api/v1/settings/smtp/test", http.StatusUnauthorized},
	}
	for _, tc := range cases {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, nil))
		if rec.Code != tc.want {
			t.Errorf("%s %s: got %d, want %d (%s)", tc.method, tc.path, rec.Code, tc.want, rec.Body)
		}
	}
	// Nothing is being sent: waiting returns at once.
	waitBackground()
}
