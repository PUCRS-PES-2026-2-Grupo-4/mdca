package http

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

// TestStaticAndParamRoutesCoexist guards the route layout required by
// docs/api/financeiro-rotas.md (§4.3): static segments such as
// /transactions/search and /transactions/pending/search must be able to live
// next to the wildcard /transactions/:id without gin panicking at registration
// time, and requests must reach the static handler.
func TestStaticAndParamRoutesCoexist(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	api := router.Group("/api/v1")

	// Wildcard first — the direction most likely to conflict.
	api.GET("/transactions/:id", tag("get-by-id"))
	api.POST("/transactions/:id/cancellation", tag("cancel"))
	api.DELETE("/transactions/:id/cancellation", tag("reactivate"))
	api.POST("/transactions/:id/payment", tag("payment"))
	api.POST("/transactions/:id/attachments", tag("attach"))
	api.DELETE("/transactions/:id/attachments/:attachmentId", tag("detach"))
	api.GET("/transactions/search", tag("search"))
	api.GET("/transactions/pending/search", tag("pending"))
	api.POST("/transactions/pending/export.ics", tag("ics"))

	cases := []struct {
		method string
		path   string
		want   string
	}{
		{http.MethodGet, "/api/v1/transactions/search", "search"},
		{http.MethodGet, "/api/v1/transactions/pending/search", "pending"},
		{http.MethodPost, "/api/v1/transactions/pending/export.ics", "ics"},
		{http.MethodGet, "/api/v1/transactions/42", "get-by-id"},
		{http.MethodPost, "/api/v1/transactions/42/cancellation", "cancel"},
		{http.MethodDelete, "/api/v1/transactions/42/cancellation", "reactivate"},
		{http.MethodPost, "/api/v1/transactions/42/payment", "payment"},
		{http.MethodPost, "/api/v1/transactions/42/attachments", "attach"},
		{http.MethodDelete, "/api/v1/transactions/42/attachments/7", "detach"},
	}
	for _, testCase := range cases {
		recorder := httptest.NewRecorder()
		request := httptest.NewRequest(testCase.method, testCase.path, nil)
		router.ServeHTTP(recorder, request)
		if recorder.Code == http.StatusNotFound {
			t.Errorf("%s %s: route not found", testCase.method, testCase.path)
			continue
		}
		if got := recorder.Body.String(); got != testCase.want {
			t.Errorf("%s %s: got handler %q, want %q", testCase.method, testCase.path, got, testCase.want)
		}
	}
}

func tag(name string) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.String(http.StatusOK, name)
	}
}

func TestSwaggerDocumentsAllRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := NewRouter(nil, nil, "", nil).(*gin.Engine)

	response := httptest.NewRecorder()
	router.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/swagger/doc.json", nil))
	if response.Code != http.StatusOK {
		t.Fatalf("swagger document: got %d, body %s", response.Code, response.Body)
	}

	var document struct {
		Paths map[string]map[string]json.RawMessage `json:"paths"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &document); err != nil {
		t.Fatalf("invalid swagger document: %v", err)
	}
	ui := httptest.NewRecorder()
	router.ServeHTTP(ui, httptest.NewRequest(http.MethodGet, "/swagger/index.html", nil))
	if ui.Code != http.StatusOK {
		t.Fatalf("swagger UI: got %d, body %s", ui.Code, ui.Body)
	}

	operations := 0
	for _, methods := range document.Paths {
		operations += len(methods)
	}
	if operations != 44 {
		t.Errorf("unexpected number of documented operations: got %d, want 44", operations)
	}
	for _, route := range router.Routes() {
		if strings.HasPrefix(route.Path, "/swagger/") {
			continue
		}
		path := route.Path
		for _, name := range []string{"projectId", "categoryId", "attachmentId", "id"} {
			path = strings.ReplaceAll(path, ":"+name, "{"+name+"}")
		}
		if _, ok := document.Paths[path][strings.ToLower(route.Method)]; !ok {
			t.Errorf("route %s %s is missing from Swagger", route.Method, route.Path)
		}
	}
	if len(document.Paths) != 27 {
		t.Errorf("unexpected number of documented paths: got %d, want 27", len(document.Paths))
	}
}

// The front on Cloudflare Pages calls this service from another origin: the
// preflight of an authenticated route must pass without a token, and downloads
// must expose the file name.
func TestNewRouterAllowsCrossOrigin(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := NewRouter(nil, nil, "", nil)

	preflight := httptest.NewRequest(http.MethodOptions, "/api/v1/transactions/pending/export.ics", nil)
	preflight.Header.Set("Origin", "https://mdca.pages.dev")
	preflight.Header.Set("Access-Control-Request-Method", http.MethodPost)
	preflight.Header.Set("Access-Control-Request-Headers", "authorization,content-type")
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, preflight)
	if recorder.Code != http.StatusNoContent {
		t.Fatalf("preflight: got %d, want %d", recorder.Code, http.StatusNoContent)
	}
	if got := recorder.Header().Get("Access-Control-Allow-Methods"); !strings.Contains(got, http.MethodPost) {
		t.Errorf("Access-Control-Allow-Methods: got %q, want POST", got)
	}

	request := httptest.NewRequest(http.MethodGet, "/health", nil)
	request.Header.Set("Origin", "https://mdca.pages.dev")
	recorder = httptest.NewRecorder()
	router.ServeHTTP(recorder, request)
	if got := recorder.Header().Get("Access-Control-Allow-Origin"); got != "*" {
		t.Errorf("Access-Control-Allow-Origin: got %q, want *", got)
	}
	if got := recorder.Header().Get("Access-Control-Expose-Headers"); got != "Content-Disposition" {
		t.Errorf("Access-Control-Expose-Headers: got %q, want Content-Disposition", got)
	}
}
