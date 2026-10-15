package http

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestSwaggerDocumentsAllRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := NewRouter(nil).(*gin.Engine)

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
	if operations != 16 {
		t.Errorf("unexpected number of documented operations: got %d, want 16", operations)
	}
	for _, route := range router.Routes() {
		if strings.HasPrefix(route.Path, "/swagger/") {
			continue
		}
		path := route.Path
		for _, name := range []string{"projectId", "id"} {
			path = strings.ReplaceAll(path, ":"+name, "{"+name+"}")
		}
		if _, ok := document.Paths[path][strings.ToLower(route.Method)]; !ok {
			t.Errorf("route %s %s is missing from Swagger", route.Method, route.Path)
		}
	}
	if len(document.Paths) != 7 {
		t.Errorf("unexpected number of documented paths: got %d, want 7", len(document.Paths))
	}
}
