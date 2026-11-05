package auth

import (
	"errors"
	"log"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

const userContextKey = "auth.user"

const (
	RoleAdmin   = "admin"
	RoleFinance = "finance"
)

// Middleware rejects requests without a valid bearer token, delegating the
// verification to the auth-service. On success the authenticated user is
// stored in the gin context and can be read with CurrentUser.
func Middleware(v Verifier) gin.HandlerFunc {
	return func(c *gin.Context) {
		header := c.GetHeader("Authorization")
		if !strings.HasPrefix(header, "Bearer ") || strings.TrimSpace(strings.TrimPrefix(header, "Bearer ")) == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "token de acesso ausente ou inválido"})
			return
		}

		u, err := v.Verify(c.Request.Context(), header)
		if err != nil {
			if errors.Is(err, ErrUnauthenticated) {
				c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "token de acesso ausente ou inválido"})
				return
			}
			log.Printf("auth middleware: %v", err)
			c.AbortWithStatusJSON(http.StatusServiceUnavailable, gin.H{"error": "serviço de autenticação indisponível"})
			return
		}
		if u.Status != "active" {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "usuário inativo ou bloqueado"})
			return
		}

		c.Set(userContextKey, u)
		c.Next()
	}
}

// RequireAnyRole must run after Middleware. It aborts with 403 unless the
// authenticated user has at least one of the given roles.
func RequireAnyRole(roles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		u, ok := CurrentUser(c)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "token de acesso ausente ou inválido"})
			return
		}
		for _, role := range roles {
			if u.HasRole(role) {
				c.Next()
				return
			}
		}
		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "acesso negado"})
	}
}

// CurrentUser returns the user set by Middleware, if any.
func CurrentUser(c *gin.Context) (User, bool) {
	v, ok := c.Get(userContextKey)
	if !ok {
		return User{}, false
	}
	u, ok := v.(User)
	return u, ok
}
