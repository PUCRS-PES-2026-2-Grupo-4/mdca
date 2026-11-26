package apperr

import (
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestStatusAndMessage(t *testing.T) {
	cases := []struct {
		err    error
		status int
		msg    string
	}{
		{InvalidInput("campo %s", "x"), http.StatusBadRequest, "campo x"},
		{Authentication("a"), http.StatusUnauthorized, "a"},
		{Forbidden("f"), http.StatusForbidden, "f"},
		{NotFound("n"), http.StatusNotFound, "n"},
		{Conflict("c"), http.StatusConflict, "c"},
		{TooManyRequests("t"), http.StatusTooManyRequests, "t"},
		{BadGateway("b"), http.StatusBadGateway, "b"},
		{Unavailable("u"), http.StatusServiceUnavailable, "u"},
		{fmt.Errorf("wrapped: %w", Forbidden("w")), http.StatusForbidden, "w"},
		{errors.New("db password=secret"), http.StatusInternalServerError, InternalMessage},
	}
	for _, tc := range cases {
		if got := Status(tc.err); got != tc.status {
			t.Errorf("Status(%v) = %d, want %d", tc.err, got, tc.status)
		}
		if got := Message(tc.err); got != tc.msg {
			t.Errorf("Message(%v) = %q, want %q", tc.err, got, tc.msg)
		}
	}
}

func TestWrite(t *testing.T) {
	gin.SetMode(gin.TestMode)
	rec := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(rec)
	Write(c, errors.New("boom"))
	if rec.Code != http.StatusInternalServerError || rec.Body.String() != `{"error":"Erro interno do servidor."}` {
		t.Fatalf("got %d %s", rec.Code, rec.Body)
	}
}
