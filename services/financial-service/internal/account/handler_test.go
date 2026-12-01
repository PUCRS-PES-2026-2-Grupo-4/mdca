package account

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

type fakeStore struct {
	accounts  map[int64]Account
	nextID    int64
	createErr error
	deleteErr error
}

func newFakeStore() *fakeStore {
	return &fakeStore{accounts: map[int64]Account{}, nextID: 1}
}

func (store *fakeStore) ListByProject(_ context.Context, projectID int64) ([]Account, error) {
	accounts := []Account{}
	for id := int64(1); id < store.nextID; id++ {
		if account, ok := store.accounts[id]; ok && account.ProjectID == projectID {
			accounts = append(accounts, account)
		}
	}
	return accounts, nil
}

func (store *fakeStore) GetByProject(_ context.Context, projectID, id int64) (Account, error) {
	account, ok := store.accounts[id]
	if !ok || account.ProjectID != projectID {
		return Account{}, ErrNotFound
	}
	return account, nil
}

func (store *fakeStore) Create(_ context.Context, account *Account) error {
	if store.createErr != nil {
		return store.createErr
	}
	account.ID = store.nextID
	store.nextID++
	store.accounts[account.ID] = *account
	return nil
}

func (store *fakeStore) Update(_ context.Context, projectID, id int64, input UpdateInput) (Account, error) {
	account, ok := store.accounts[id]
	if !ok || account.ProjectID != projectID {
		return Account{}, ErrNotFound
	}
	if input.Name != nil {
		account.Name = *input.Name
	}
	if input.Number != nil {
		account.Number = *input.Number
	}
	if input.Bank != nil {
		account.Bank = *input.Bank
	}
	if input.Agency != nil {
		account.Agency = *input.Agency
	}
	store.accounts[id] = account
	return account, nil
}

func (store *fakeStore) Delete(_ context.Context, projectID, id int64) error {
	if store.deleteErr != nil {
		return store.deleteErr
	}
	account, ok := store.accounts[id]
	if !ok || account.ProjectID != projectID {
		return ErrNotFound
	}
	delete(store.accounts, id)
	return nil
}

func (store *fakeStore) ListAll(_ context.Context) ([]Account, error) {
	accounts := []Account{}
	for _, account := range store.accounts {
		accounts = append(accounts, account)
	}
	sort.Slice(accounts, func(i, j int) bool { return accounts[i].ID < accounts[j].ID })
	return accounts, nil
}

func newTestRouter(store Store) *gin.Engine {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	NewHandler(store).RegisterRoutes(router.Group("/api/v1"))
	return router
}

func request(router http.Handler, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, req)
	return response
}

func TestAccountCRUDAndProjectScope(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store)
	path := "/api/v1/projects/7/accounts"
	response := request(router, http.MethodPost, path, `{"name":"  Principal  ","number":" 123 ","bank":" Banco ","agency":" 001 "}`)
	if response.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", response.Code, response.Body)
	}
	var created Account
	if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.ID != 1 || created.ProjectID != 7 || created.Name != "Principal" || created.Number != "123" || created.Bank != "Banco" || created.Agency != "001" {
		t.Fatalf("unexpected account: %+v", created)
	}
	response = request(router, http.MethodPatch, path+"/1", `{"name":"  Reserva  "}`)
	if response.Code != http.StatusOK {
		t.Fatalf("update: got %d, body %s", response.Code, response.Body)
	}
	if store.accounts[1].Name != "Reserva" || store.accounts[1].Number != "123" {
		t.Fatalf("unexpected updated account: %+v", store.accounts[1])
	}
	if response := request(router, http.MethodGet, "/api/v1/projects/8/accounts/1", ""); response.Code != http.StatusNotFound {
		t.Fatalf("cross-project get: got %d", response.Code)
	}
	if response := request(router, http.MethodDelete, "/api/v1/projects/8/accounts/1", ""); response.Code != http.StatusNotFound {
		t.Fatalf("cross-project delete: got %d", response.Code)
	}
	if response := request(router, http.MethodDelete, path+"/1", ""); response.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d", response.Code)
	}
}

func TestAccountValidationAndConflicts(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store)
	path := "/api/v1/projects/7/accounts"
	valid := `{"name":"Principal","number":"123","bank":"Banco","agency":"001"}`
	cases := []struct {
		name, method, path, body string
		want                     int
	}{
		{"invalid project", http.MethodPost, "/api/v1/projects/0/accounts", valid, http.StatusBadRequest},
		{"blank field", http.MethodPost, path, `{"name":" ","number":"123","bank":"Banco","agency":"001"}`, http.StatusBadRequest},
		{"invalid JSON", http.MethodPost, path, `{`, http.StatusBadRequest},
		{"empty patch", http.MethodPatch, path + "/1", `{}`, http.StatusBadRequest},
		{"blank patch", http.MethodPatch, path + "/1", `{"name":" "}`, http.StatusBadRequest},
		{"missing account", http.MethodPatch, path + "/1", `{"name":"X"}`, http.StatusNotFound},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			response := request(router, test.method, test.path, test.body)
			if response.Code != test.want {
				t.Fatalf("got %d, want %d (body %s)", response.Code, test.want, response.Body)
			}
		})
	}
	store.createErr = ErrConflict
	if response := request(router, http.MethodPost, path, valid); response.Code != http.StatusConflict {
		t.Fatalf("duplicate: got %d", response.Code)
	}
	store.deleteErr = ErrInUse
	if response := request(router, http.MethodDelete, path+"/1", ""); response.Code != http.StatusConflict {
		t.Fatalf("in-use delete: got %d", response.Code)
	}
}

// TestAccountLimitsCountCharacters pins the VARCHAR(n) limits (name and bank
// 120, number and agency 40): they count characters of the trimmed value, so
// accented text that fits is accepted and surrounding spaces do not count.
func TestAccountLimitsCountCharacters(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store)
	path := "/api/v1/projects/7/accounts"
	body := func(name, number, bank, agency string) string {
		return `{"name":"` + name + `","number":"` + number + `","bank":"` + bank + `","agency":"` + agency + `"}`
	}

	cases := []struct {
		name, body string
		want       int
		wantError  string
	}{
		{"exact limits in multibyte", body(strings.Repeat("ç", 120), strings.Repeat("º", 40), strings.Repeat("ã", 120), strings.Repeat("é", 40)), http.StatusCreated, ""},
		{"61 multibyte name (122 bytes)", body(strings.Repeat("ç", 61), "1", "Banco", "1"), http.StatusCreated, ""},
		{"surrounding spaces do not count", body("  "+strings.Repeat("ç", 120)+"  ", "1", "Banco", "  "+strings.Repeat("9", 40)+"  "), http.StatusCreated, ""},
		{"120 outside the BMP", body(strings.Repeat("😀", 120), "1", strings.Repeat("😀", 120), strings.Repeat("😀", 40)), http.StatusCreated, ""},
		{"121 multibyte name", body(strings.Repeat("ç", 121), "1", "Banco", "1"), http.StatusBadRequest, "name exceeds maximum length of 120"},
		{"121 outside the BMP name", body(strings.Repeat("😀", 121), "1", "Banco", "1"), http.StatusBadRequest, "name exceeds maximum length of 120"},
		{"41 multibyte number", body("Conta", strings.Repeat("º", 41), "Banco", "1"), http.StatusBadRequest, "number exceeds maximum length of 40"},
		{"121 multibyte bank", body("Conta", "1", strings.Repeat("ã", 121), "1"), http.StatusBadRequest, "bank exceeds maximum length of 120"},
		{"41 multibyte agency", body("Conta", "1", "Banco", strings.Repeat("é", 41)), http.StatusBadRequest, "agency exceeds maximum length of 40"},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			response := request(router, http.MethodPost, path, test.body)
			if response.Code != test.want {
				t.Fatalf("got %d, want %d (body %s)", response.Code, test.want, response.Body)
			}
			if test.wantError == "" {
				return
			}
			var payload struct {
				Error string `json:"error"`
			}
			if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
				t.Fatal(err)
			}
			if payload.Error != test.wantError {
				t.Fatalf("got error %q, want %q", payload.Error, test.wantError)
			}
		})
	}

	if response := request(router, http.MethodPatch, path+"/1", `{"name":"`+strings.Repeat("ç", 121)+`"}`); response.Code != http.StatusBadRequest {
		t.Fatalf("patch 121: got %d, body %s", response.Code, response.Body)
	}
	if response := request(router, http.MethodPatch, path+"/1", `{"name":" `+strings.Repeat("ç", 120)+` "}`); response.Code != http.StatusOK {
		t.Fatalf("patch 120: got %d, body %s", response.Code, response.Body)
	}
	if got := store.accounts[1].Name; got != strings.Repeat("ç", 120) {
		t.Fatalf("patched name stored as %q", got)
	}
}

func TestAccountFlatLookup(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store)

	response := request(router, http.MethodGet, "/api/v1/accounts", "")
	if response.Code != http.StatusOK || strings.TrimSpace(response.Body.String()) != "[]" {
		t.Fatalf("empty lookup: got %d %s", response.Code, response.Body)
	}

	request(router, http.MethodPost, "/api/v1/projects/7/accounts", `{"name":"Caixa","number":"1","bank":"Banco","agency":"001"}`)
	request(router, http.MethodPost, "/api/v1/projects/8/accounts", `{"name":"Corrente","number":"2","bank":"Banco","agency":"001"}`)
	response = request(router, http.MethodGet, "/api/v1/accounts", "")
	var lookups []map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &lookups); err != nil {
		t.Fatal(err)
	}
	if len(lookups) != 2 || lookups[0]["name"] != "Caixa" || lookups[1]["name"] != "Corrente" || len(lookups[0]) != 3 {
		t.Fatalf("lookup: got %s", response.Body)
	}
	// The project lets the transaction form offer only that project's accounts.
	if lookups[0]["projectId"] != float64(7) || lookups[1]["projectId"] != float64(8) {
		t.Fatalf("lookup: got %s", response.Body)
	}
}
