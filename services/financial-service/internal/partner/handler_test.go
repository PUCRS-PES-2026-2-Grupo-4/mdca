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

func TestPartnerCreateAndList(t *testing.T) {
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

	if response := do(router, http.MethodGet, "/api/v1/partners/1", ""); response.Code != http.StatusNotFound {
		t.Fatalf("item routes are not registered: got %d", response.Code)
	}
}

func TestPartnerValidation(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store)
	do(router, http.MethodPost, "/api/v1/partners", `{"name":"Doador Um"}`)

	tooLong := `{"name":"` + strings.Repeat("a", 121) + `"}`
	cases := []struct {
		name, method, path, body string
		want                     int
		wantError                string
	}{
		{"missing name", http.MethodPost, "/api/v1/partners", `{}`, http.StatusBadRequest, "o nome do parceiro é obrigatório"},
		{"blank name", http.MethodPost, "/api/v1/partners", `{"name":"   "}`, http.StatusBadRequest, "o nome do parceiro é obrigatório"},
		{"name too long", http.MethodPost, "/api/v1/partners", tooLong, http.StatusBadRequest, "Nome muito longo: máximo 120 caracteres."},
		{"malformed json", http.MethodPost, "/api/v1/partners", `{`, http.StatusBadRequest, "invalid JSON body"},
		{"duplicate create", http.MethodPost, "/api/v1/partners", `{"name":"Doador Um"}`, http.StatusConflict, "Já existe um parceiro com esse nome."},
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

// TestPartnerNameCountsCharacters pins partners.name's VARCHAR(120): the limit
// counts characters of the trimmed name, not UTF-8 bytes.
func TestPartnerNameCountsCharacters(t *testing.T) {
	router := newTestRouter(newFakeStore())
	cases := []struct {
		name, value string
		want        int
	}{
		{"61 multibyte (122 bytes)", strings.Repeat("ç", 61), http.StatusCreated},
		{"120 multibyte", strings.Repeat("ã", 120), http.StatusCreated},
		{"120 outside the BMP", strings.Repeat("😀", 120), http.StatusCreated},
		{"120 with surrounding spaces", "  " + strings.Repeat("é", 120) + "  ", http.StatusCreated},
		{"121 multibyte", strings.Repeat("ç", 121), http.StatusBadRequest},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			response := do(router, http.MethodPost, "/api/v1/partners", `{"name":"`+test.value+`"}`)
			if response.Code != test.want {
				t.Fatalf("got %d, want %d (body %s)", response.Code, test.want, response.Body)
			}
			if test.want == http.StatusBadRequest {
				if message := decodeError(t, response); message != "Nome muito longo: máximo 120 caracteres." {
					t.Fatalf("got error %q", message)
				}
				return
			}
			var created Partner
			if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil {
				t.Fatal(err)
			}
			if want := strings.TrimSpace(test.value); created.Name != want {
				t.Fatalf("name stored as %q, want %q", created.Name, want)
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

}
