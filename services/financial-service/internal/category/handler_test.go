package category

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

type fakeStore struct {
	categories map[int64]Category
	nextID     int64
}

func newFakeStore() *fakeStore {
	return &fakeStore{categories: map[int64]Category{}, nextID: 1}
}

func (s *fakeStore) List(_ context.Context) ([]Category, error) {
	out := []Category{}
	for id := int64(1); id < s.nextID; id++ {
		if c, ok := s.categories[id]; ok {
			out = append(out, c)
		}
	}
	return out, nil
}

func (s *fakeStore) Get(_ context.Context, id int64) (*Category, error) {
	c, ok := s.categories[id]
	if !ok {
		return nil, ErrNotFound
	}
	return &c, nil
}

func (s *fakeStore) Create(_ context.Context, c *Category) error {
	for _, existing := range s.categories {
		if existing.Name == c.Name {
			return ErrConflict
		}
	}
	c.ID = s.nextID
	s.nextID++
	s.categories[c.ID] = *c
	return nil
}

func (s *fakeStore) Update(_ context.Context, c *Category) error {
	if _, ok := s.categories[c.ID]; !ok {
		return ErrNotFound
	}
	s.categories[c.ID] = *c
	return nil
}

func (s *fakeStore) Delete(_ context.Context, id int64) error {
	if _, ok := s.categories[id]; !ok {
		return ErrNotFound
	}
	delete(s.categories, id)
	return nil
}

func newTestRouter(store Store) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	NewHandler(store).RegisterRoutes(r.Group("/api/v1"))
	return r
}

func do(r http.Handler, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

func TestCategoryCRUD(t *testing.T) {
	r := newTestRouter(newFakeStore())

	rec := do(r, http.MethodPost, "/api/v1/categories", `{"name":"  Pessoal  "}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", rec.Code, rec.Body)
	}
	var created Category
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.ID != 1 || created.Name != "Pessoal" || created.Kind != "despesa" {
		t.Fatalf("unexpected created category: %+v", created)
	}
	if got, want := rec.Body.String(), `{"id":1,"name":"Pessoal","kind":"despesa"}`; got != want {
		t.Fatalf("create body: got %s, want %s", got, want)
	}

	if rec := do(r, http.MethodPost, "/api/v1/categories", `{"name":"Pessoal"}`); rec.Code != http.StatusConflict {
		t.Fatalf("duplicate create: got %d", rec.Code)
	}

	rec = do(r, http.MethodGet, "/api/v1/categories/1", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("get: got %d", rec.Code)
	}
	if got, want := rec.Body.String(), `{"id":1,"name":"Pessoal","kind":"despesa"}`; got != want {
		t.Fatalf("get body: got %s, want %s", got, want)
	}

	rec = do(r, http.MethodGet, "/api/v1/categories", "")
	var list []Category
	_ = json.Unmarshal(rec.Body.Bytes(), &list)
	if rec.Code != http.StatusOK || len(list) != 1 {
		t.Fatalf("list: got %d, %d items", rec.Code, len(list))
	}
	if list[0].Kind != "despesa" {
		t.Fatalf("list kind: got %q", list[0].Kind)
	}

	rec = do(r, http.MethodPut, "/api/v1/categories/1", `{"name":"Infra"}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "Infra") {
		t.Fatalf("update: got %d, body %s", rec.Code, rec.Body)
	}
	if !strings.Contains(rec.Body.String(), `"kind":"despesa"`) {
		t.Fatalf("update must preserve kind: got %s", rec.Body)
	}

	if rec := do(r, http.MethodDelete, "/api/v1/categories/1", ""); rec.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d", rec.Code)
	}
	if rec := do(r, http.MethodGet, "/api/v1/categories/1", ""); rec.Code != http.StatusNotFound {
		t.Fatalf("get after delete: got %d", rec.Code)
	}
}

func TestCategoryKind(t *testing.T) {
	r := newTestRouter(newFakeStore())

	rec := do(r, http.MethodPost, "/api/v1/categories", `{"name":"Doações","kind":"receita"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create receita: got %d, body %s", rec.Code, rec.Body)
	}
	if got, want := rec.Body.String(), `{"id":1,"name":"Doações","kind":"receita"}`; got != want {
		t.Fatalf("create body: got %s, want %s", got, want)
	}

	rec = do(r, http.MethodPost, "/api/v1/categories", `{"name":"Aluguel","kind":"despesa"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create despesa: got %d, body %s", rec.Code, rec.Body)
	}

	rec = do(r, http.MethodPut, "/api/v1/categories/1", `{"name":"Doações","kind":"despesa"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("update kind: got %d, body %s", rec.Code, rec.Body)
	}
	if !strings.Contains(rec.Body.String(), `"kind":"despesa"`) || !strings.Contains(rec.Body.String(), `"name":"Doações"`) {
		t.Fatalf("update kind body: got %s", rec.Body)
	}

	rec = do(r, http.MethodPut, "/api/v1/categories/1", `{"name":"Doações Recebidas"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("update name: got %d, body %s", rec.Code, rec.Body)
	}
	if !strings.Contains(rec.Body.String(), `"kind":"despesa"`) {
		t.Fatalf("kind must be preserved: got %s", rec.Body)
	}

	cases := []struct {
		name, body string
	}{
		{"unknown kind", `{"name":"X","kind":"transferencia"}`},
		{"blank kind", `{"name":"X","kind":"  "}`},
		{"empty kind", `{"name":"X","kind":""}`},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			rec := do(r, http.MethodPost, "/api/v1/categories", test.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("post got %d, want 400 (body %s)", rec.Code, rec.Body)
			}
			if !strings.Contains(rec.Body.String(), "Tipo inválido. Use receita, despesa.") {
				t.Fatalf("post body %s", rec.Body)
			}
			rec = do(r, http.MethodPut, "/api/v1/categories/1", test.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("put got %d, want 400 (body %s)", rec.Code, rec.Body)
			}
			if !strings.Contains(rec.Body.String(), "Tipo inválido. Use receita, despesa.") {
				t.Fatalf("put body %s", rec.Body)
			}
		})
	}
}

func TestCategoryValidation(t *testing.T) {
	r := newTestRouter(newFakeStore())

	cases := []struct {
		name, method, path, body string
		want                     int
	}{
		{"missing name", http.MethodPost, "/api/v1/categories", `{}`, http.StatusBadRequest},
		{"blank name", http.MethodPost, "/api/v1/categories", `{"name":"   "}`, http.StatusBadRequest},
		{"name too long", http.MethodPost, "/api/v1/categories", `{"name":"` + strings.Repeat("a", 121) + `"}`, http.StatusBadRequest},
		{"malformed json", http.MethodPost, "/api/v1/categories", `{`, http.StatusBadRequest},
		{"update without name", http.MethodPut, "/api/v1/categories/1", `{"kind":"receita"}`, http.StatusBadRequest},
		{"invalid id", http.MethodGet, "/api/v1/categories/abc", "", http.StatusBadRequest},
		{"update missing", http.MethodPut, "/api/v1/categories/99", `{"name":"X"}`, http.StatusNotFound},
		{"delete missing", http.MethodDelete, "/api/v1/categories/99", "", http.StatusNotFound},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if rec := do(r, tc.method, tc.path, tc.body); rec.Code != tc.want {
				t.Fatalf("got %d, want %d (body %s)", rec.Code, tc.want, rec.Body)
			}
		})
	}
}
