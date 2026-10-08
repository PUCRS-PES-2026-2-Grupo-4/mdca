package partner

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
	partners  map[int64]Partner
	nextID    int64
	listErr   error
	createErr error
	getErr    error
	updateErr error
	deleteErr error
}

func newFakeStore() *fakeStore {
	return &fakeStore{partners: map[int64]Partner{}, nextID: 1}
}

func (store *fakeStore) List(_ context.Context) ([]Partner, error) {
	if store.listErr != nil {
		return nil, store.listErr
	}
	partners := []Partner{}
	for id := int64(1); id < store.nextID; id++ {
		if partner, ok := store.partners[id]; ok {
			partners = append(partners, partner)
		}
	}
	return partners, nil
}

func (store *fakeStore) Get(_ context.Context, id int64) (Partner, error) {
	if store.getErr != nil {
		return Partner{}, store.getErr
	}
	partner, ok := store.partners[id]
	if !ok {
		return Partner{}, ErrNotFound
	}
	return partner, nil
}

func (store *fakeStore) Create(_ context.Context, partner *Partner) error {
	if store.createErr != nil {
		return store.createErr
	}
	for _, existing := range store.partners {
		if existing.Name == partner.Name {
			return ErrConflict
		}
	}
	partner.ID = store.nextID
	store.nextID++
	store.partners[partner.ID] = *partner
	return nil
}

func (store *fakeStore) Update(_ context.Context, partner *Partner) error {
	if store.updateErr != nil {
		return store.updateErr
	}
	if _, ok := store.partners[partner.ID]; !ok {
		return ErrNotFound
	}
	for id, existing := range store.partners {
		if id != partner.ID && existing.Name == partner.Name {
			return ErrConflict
		}
	}
	store.partners[partner.ID] = *partner
	return nil
}

func (store *fakeStore) Delete(_ context.Context, id int64) error {
	if store.deleteErr != nil {
		return store.deleteErr
	}
	if _, ok := store.partners[id]; !ok {
		return ErrNotFound
	}
	delete(store.partners, id)
	return nil
}

func newTestRouter(store Store) *gin.Engine {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	NewHandler(store).RegisterRoutes(router.Group("/api/v1"))
	return router
}

func do(router http.Handler, method, path, body string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	return response
}

func decodeError(t *testing.T, response *httptest.ResponseRecorder) string {
	t.Helper()
	var body struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode error body: %v (body %s)", err, response.Body)
	}
	return body.Error
}

func TestPartnerCRUD(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store)

	response := do(router, http.MethodPost, "/api/v1/partners", `{"name":"  Instituto Horizonte  "}`)
	if response.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", response.Code, response.Body)
	}
	if got, want := response.Body.String(), `{"id":1,"name":"Instituto Horizonte"}`; got != want {
		t.Fatalf("create body: got %s, want %s", got, want)
	}

	if response := do(router, http.MethodPost, "/api/v1/partners", `{"name":"Fundação Aurora"}`); response.Code != http.StatusCreated {
		t.Fatalf("second create: got %d, body %s", response.Code, response.Body)
	}

	response = do(router, http.MethodGet, "/api/v1/partners", "")
	if response.Code != http.StatusOK {
		t.Fatalf("list: got %d", response.Code)
	}
	if got, want := response.Body.String(), `[{"id":1,"name":"Instituto Horizonte"},{"id":2,"name":"Fundação Aurora"}]`; got != want {
		t.Fatalf("list body: got %s, want %s", got, want)
	}

	response = do(router, http.MethodGet, "/api/v1/partners/1", "")
	if response.Code != http.StatusOK {
		t.Fatalf("get: got %d", response.Code)
	}
	if got, want := response.Body.String(), `{"id":1,"name":"Instituto Horizonte"}`; got != want {
		t.Fatalf("get body: got %s, want %s", got, want)
	}

	response = do(router, http.MethodPut, "/api/v1/partners/1", `{"name":"  Instituto Aurora  "}`)
	if response.Code != http.StatusOK {
		t.Fatalf("update: got %d, body %s", response.Code, response.Body)
	}
	if got, want := response.Body.String(), `{"id":1,"name":"Instituto Aurora"}`; got != want {
		t.Fatalf("update body: got %s, want %s", got, want)
	}
	if store.partners[1].Name != "Instituto Aurora" {
		t.Fatalf("stored partner: %+v", store.partners[1])
	}

	if response := do(router, http.MethodDelete, "/api/v1/partners/1", ""); response.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d", response.Code)
	}
	if response := do(router, http.MethodGet, "/api/v1/partners/1", ""); response.Code != http.StatusNotFound {
		t.Fatalf("get after delete: got %d", response.Code)
	}
}

func TestPartnerValidation(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store)
	do(router, http.MethodPost, "/api/v1/partners", `{"name":"Doador Um"}`)
	do(router, http.MethodPost, "/api/v1/partners", `{"name":"Doador Dois"}`)

	tooLong := `{"name":"` + strings.Repeat("a", 121) + `"}`
	cases := []struct {
		name, method, path, body string
		want                     int
		wantError                string
	}{
		{"missing name", http.MethodPost, "/api/v1/partners", `{}`, http.StatusBadRequest, "name é obrigatório."},
		{"blank name", http.MethodPost, "/api/v1/partners", `{"name":"   "}`, http.StatusBadRequest, "name é obrigatório."},
		{"name too long", http.MethodPost, "/api/v1/partners", tooLong, http.StatusBadRequest, "name muito longo: máximo 120 caracteres."},
		{"malformed json", http.MethodPost, "/api/v1/partners", `{`, http.StatusBadRequest, "invalid JSON body"},
		{"invalid id", http.MethodGet, "/api/v1/partners/abc", "", http.StatusBadRequest, "id inválido."},
		{"get missing", http.MethodGet, "/api/v1/partners/99", "", http.StatusNotFound, "Parceiro não encontrado."},
		{"update missing", http.MethodPut, "/api/v1/partners/99", `{"name":"X"}`, http.StatusNotFound, "Parceiro não encontrado."},
		{"update blank name", http.MethodPut, "/api/v1/partners/99", `{"name":" "}`, http.StatusBadRequest, "name é obrigatório."},
		{"delete missing", http.MethodDelete, "/api/v1/partners/99", "", http.StatusNotFound, "Parceiro não encontrado."},
		{"duplicate create", http.MethodPost, "/api/v1/partners", `{"name":"Doador Um"}`, http.StatusConflict, "Já existe um parceiro com esse nome."},
		{"duplicate update", http.MethodPut, "/api/v1/partners/2", `{"name":"Doador Um"}`, http.StatusConflict, "Já existe um parceiro com esse nome."},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			response := do(router, test.method, test.path, test.body)
			if response.Code != test.want {
				t.Fatalf("got %d, want %d (body %s)", response.Code, test.want, response.Body)
			}
			if message := decodeError(t, response); message != test.wantError {
				t.Fatalf("got error %q, want %q", message, test.wantError)
			}
		})
	}
}

func TestPartnerStoreErrors(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store)

	store.listErr = context.DeadlineExceeded
	response := do(router, http.MethodGet, "/api/v1/partners", "")
	if response.Code != http.StatusInternalServerError {
		t.Fatalf("list: got %d", response.Code)
	}
	if message := decodeError(t, response); message != "erro interno do servidor" {
		t.Fatalf("list error: got %q", message)
	}

	store.listErr = nil
	store.createErr = context.DeadlineExceeded
	if response := do(router, http.MethodPost, "/api/v1/partners", `{"name":"Novo"}`); response.Code != http.StatusInternalServerError {
		t.Fatalf("create: got %d", response.Code)
	}

	store.createErr = nil
	do(router, http.MethodPost, "/api/v1/partners", `{"name":"Existente"}`)
	store.getErr = context.DeadlineExceeded
	if response := do(router, http.MethodGet, "/api/v1/partners/1", ""); response.Code != http.StatusInternalServerError {
		t.Fatalf("get: got %d", response.Code)
	}

	store.getErr = nil
	store.updateErr = context.DeadlineExceeded
	if response := do(router, http.MethodPut, "/api/v1/partners/1", `{"name":"Novo Nome"}`); response.Code != http.StatusInternalServerError {
		t.Fatalf("update: got %d", response.Code)
	}

	store.updateErr = nil
	store.deleteErr = context.DeadlineExceeded
	if response := do(router, http.MethodDelete, "/api/v1/partners/1", ""); response.Code != http.StatusInternalServerError {
		t.Fatalf("delete: got %d", response.Code)
	}
}
