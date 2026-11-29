package auth

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

type fakeVerifier struct{}

func (fakeVerifier) Verify(context.Context, string) (User, error) {
	return User{ID: 1, Status: "active"}, nil
}

func TestMiddlewareKeepsAuthorizationInRequestContext(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	var got string
	router.GET("/", Middleware(fakeVerifier{}), func(c *gin.Context) {
		got = Authorization(c.Request.Context())
	})

	request := httptest.NewRequest(http.MethodGet, "/", nil)
	request.Header.Set("Authorization", "Bearer abc")
	router.ServeHTTP(httptest.NewRecorder(), request)

	if got != "Bearer abc" {
		t.Errorf("Authorization(ctx) = %q, want %q", got, "Bearer abc")
	}
}
