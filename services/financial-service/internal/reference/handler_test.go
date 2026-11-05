package reference

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/date"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/management"
)

type fakeLister struct {
	projects []management.Project
	err      error
}

func (lister *fakeLister) List(_ context.Context) ([]management.Project, error) {
	if lister.err != nil {
		return nil, lister.err
	}
	return lister.projects, nil
}

func newTestRouter(lister ProjectLister) *gin.Engine {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	NewHandler(lister).RegisterRoutes(router.Group("/api/v1"))
	return router
}

func do(router http.Handler, method, path string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(method, path, nil)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	return response
}

func TestToday(t *testing.T) {
	router := newTestRouter(&fakeLister{})
	response := do(router, http.MethodGet, "/api/v1/today")
	if response.Code != http.StatusOK {
		t.Fatalf("got %d, body %s", response.Code, response.Body)
	}
	var body finance.TodayResponseDTO
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Today != date.Today().String() {
		t.Fatalf("today: got %q, want %q", body.Today, date.Today().String())
	}
	if !regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`).MatchString(body.Today) {
		t.Fatalf("today format: got %q", body.Today)
	}
	if got, want := response.Body.String(), `{"today":"`+date.Today().String()+`"}`; got != want {
		t.Fatalf("body: got %s, want %s", got, want)
	}
}

func TestProjectsLookup(t *testing.T) {
	lister := &fakeLister{projects: []management.Project{
		{ID: 3, Name: "Inclusão Digital"},
		{ID: 1, Name: "Reforço Escolar"},
	}}
	router := newTestRouter(lister)
	response := do(router, http.MethodGet, "/api/v1/projects")
	if response.Code != http.StatusOK {
		t.Fatalf("got %d, body %s", response.Code, response.Body)
	}
	if got, want := response.Body.String(), `[{"id":3,"name":"Inclusão Digital"},{"id":1,"name":"Reforço Escolar"}]`; got != want {
		t.Fatalf("body: got %s, want %s", got, want)
	}
}

func TestProjectsEmpty(t *testing.T) {
	router := newTestRouter(&fakeLister{projects: []management.Project{}})
	response := do(router, http.MethodGet, "/api/v1/projects")
	if response.Code != http.StatusOK {
		t.Fatalf("got %d", response.Code)
	}
	if got, want := response.Body.String(), "[]"; got != want {
		t.Fatalf("body: got %s, want %s", got, want)
	}
}

func TestProjectsOutage(t *testing.T) {
	lister := &fakeLister{err: errors.New("management-service indisponível")}
	router := newTestRouter(lister)
	response := do(router, http.MethodGet, "/api/v1/projects")
	if response.Code != http.StatusBadGateway {
		t.Fatalf("got %d, body %s", response.Code, response.Body)
	}
	var body struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Error != "management-service indisponível" {
		t.Fatalf("error: got %q", body.Error)
	}
	if !strings.Contains(response.Body.String(), `"error"`) {
		t.Fatalf("body: got %s", response.Body)
	}
}
