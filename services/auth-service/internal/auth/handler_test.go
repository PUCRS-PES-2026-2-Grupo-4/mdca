package auth

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/gin-gonic/gin"
)

func newTestRouter(svc *Service) *gin.Engine {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	NewHandler(svc).Routes(router.Group("/api/v1"))
	return router
}

func postJSON(t *testing.T, router http.Handler, path string, body any) (int, ErrorResponse) {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(string(raw)))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	var resp ErrorResponse
	_ = json.Unmarshal(rec.Body.Bytes(), &resp)
	return rec.Code, resp
}

func TestLoginHandlerInactiveUserIs401(t *testing.T) {
	m := newMockRepo()
	u := userWithPassword(t, 1, "johndoe", "john@example.com", "password123", []string{"finance"}, "inactive")
	m.getByEmail = func(context.Context, string) (*user.User, error) { return u, nil }

	code, resp := postJSON(t, newTestRouter(newTestService(m)), "/api/v1/login",
		LoginRequest{Email: u.Email, Password: "password123"})
	if code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", code)
	}
	if resp.Error != "Usuário inativo ou bloqueado." {
		t.Errorf("unexpected error message: %q", resp.Error)
	}
}

func TestRefreshHandlerBannedUserIs401(t *testing.T) {
	m := newMockRepo()
	svc := newTestService(m)
	refresh := svc.token(t, 1, tokenTypeRefresh, svc.refreshExpires)
	// The stored row. The fake hands out copies, like a real read, so only
	// the repository's own writes (the conditional revoke) change it.
	stored := user.User{ID: 1, Roles: []string{"finance"}, Status: "banned", RefreshToken: &refresh}
	m.getByID = func(context.Context, int64) (*user.User, error) { cp := stored; return &cp, nil }
	m.revokeRefreshToken = func(_ context.Context, id int64, token string) error {
		if id == stored.ID && stored.RefreshToken != nil && *stored.RefreshToken == token {
			stored.RefreshToken = nil
		}
		return nil
	}
	router := newTestRouter(svc)

	code, resp := postJSON(t, router, "/api/v1/refresh", TokenRequest{RefreshToken: refresh})
	if code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", code)
	}
	if resp.Error != "Usuário inativo ou bloqueado." {
		t.Errorf("unexpected error message: %q", resp.Error)
	}

	if stored.RefreshToken != nil {
		t.Fatal("expected the stored refresh token to be revoked")
	}
	if stored.Status != "banned" || len(m.updatedUsers) != 0 {
		t.Errorf("the revoke must write only the token (status %q, %d whole-row updates)",
			stored.Status, len(m.updatedUsers))
	}

	// The token was revoked: even if the user is reactivated, it no longer works.
	stored.Status = "active"
	code, resp = postJSON(t, router, "/api/v1/refresh", TokenRequest{RefreshToken: refresh})
	if code != http.StatusUnauthorized || resp.Error != "Token de refresh inválido." {
		t.Errorf("expected revoked refresh token to be refused, got %d %q", code, resp.Error)
	}
}
