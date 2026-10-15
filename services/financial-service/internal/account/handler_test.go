package account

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
	accounts      map[int64]Account
	nextID        int64
	createErr     error
	deleteErr     error
	deleteByIDErr error
	inUse         map[int64]bool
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
	for id := int64(1); id < store.nextID; id++ {
		if account, ok := store.accounts[id]; ok {
			accounts = append(accounts, account)
		}
	}
	return accounts, nil
}

func (store *fakeStore) GetByID(_ context.Context, id int64) (Account, error) {
	account, ok := store.accounts[id]
	if !ok {
		return Account{}, ErrNotFound
	}
	return account, nil
}

func (store *fakeStore) UpdateByID(_ context.Context, id int64, input UpdateInput) (Account, error) {
	account, ok := store.accounts[id]
	if !ok {
		return Account{}, ErrNotFound
	}
	if input.ProjectID != nil {
		if *input.ProjectID != account.ProjectID && store.inUse[id] {
			return Account{}, ErrProjectLocked
		}
		account.ProjectID = *input.ProjectID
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

func (store *fakeStore) DeleteByID(_ context.Context, id int64) error {
	if store.deleteByIDErr != nil {
		return store.deleteByIDErr
	}
	if _, ok := store.accounts[id]; !ok {
		return ErrNotFound
	}
	delete(store.accounts, id)
	return nil
}

type fakeProjects struct {
	known map[int64]bool
	err   error
}

func (projects *fakeProjects) Exists(_ context.Context, id int64) (bool, error) {
	if projects.err != nil {
		return false, projects.err
	}
	if projects.known == nil {
		return true, nil
	}
	return projects.known[id], nil
}

func newTestRouter(store Store, projects ProjectChecker) *gin.Engine {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	NewHandler(store, projects).RegisterRoutes(router.Group("/api/v1"))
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
	router := newTestRouter(store, &fakeProjects{})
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
	router := newTestRouter(store, &fakeProjects{})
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

func errorBody(t *testing.T, response *httptest.ResponseRecorder) string {
	t.Helper()
	var body struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode error body: %v (body %s)", err, response.Body)
	}
	return body.Error
}

func TestAccountFlatLookupAndCreate(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store, &fakeProjects{known: map[int64]bool{7: true}})

	response := request(router, http.MethodGet, "/api/v1/accounts", "")
	if response.Code != http.StatusOK {
		t.Fatalf("empty list: got %d", response.Code)
	}
	if got, want := response.Body.String(), "[]"; got != want {
		t.Fatalf("empty list body: got %s, want %s", got, want)
	}

	response = request(router, http.MethodPost, "/api/v1/accounts", `{"projectId":7,"name":"  Caixa  ","number":" 42 ","bank":" Itaú ","agency":" 123 "}`)
	if response.Code != http.StatusCreated {
		t.Fatalf("create: got %d, body %s", response.Code, response.Body)
	}
	var created Account
	if err := json.Unmarshal(response.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if created.ID != 1 || created.ProjectID != 7 || created.Name != "Caixa" || created.Number != "42" || created.Bank != "Itaú" || created.Agency != "123" {
		t.Fatalf("unexpected account: %+v", created)
	}

	response = request(router, http.MethodGet, "/api/v1/accounts", "")
	if response.Code != http.StatusOK {
		t.Fatalf("list: got %d", response.Code)
	}
	if got, want := response.Body.String(), `[{"id":1,"name":"Caixa"}]`; got != want {
		t.Fatalf("list body: got %s, want %s", got, want)
	}
}

func TestAccountFlatValidation(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store, &fakeProjects{known: map[int64]bool{7: true}})
	request(router, http.MethodPost, "/api/v1/accounts", `{"projectId":7,"name":"Principal","number":"123","bank":"Banco","agency":"001"}`)

	tooLongName := `{"projectId":7,"name":"` + strings.Repeat("a", 121) + `"}`
	tooLongNumber := `{"projectId":7,"name":"Ok","number":"` + strings.Repeat("1", 41) + `"}`
	cases := []struct {
		name, method, path, body string
		want                     int
		wantError                string
	}{
		{"missing project", http.MethodPost, "/api/v1/accounts", `{"name":"X"}`, http.StatusBadRequest, "projectId é obrigatório."},
		{"zero project", http.MethodPost, "/api/v1/accounts", `{"projectId":0,"name":"X"}`, http.StatusBadRequest, "projectId é obrigatório."},
		{"unknown project", http.MethodPost, "/api/v1/accounts", `{"projectId":99,"name":"X"}`, http.StatusUnprocessableEntity, "Projeto 99 não existe."},
		{"missing name", http.MethodPost, "/api/v1/accounts", `{"projectId":7}`, http.StatusBadRequest, "name é obrigatório."},
		{"blank name", http.MethodPost, "/api/v1/accounts", `{"projectId":7,"name":"   "}`, http.StatusBadRequest, "name é obrigatório."},
		{"name too long", http.MethodPost, "/api/v1/accounts", tooLongName, http.StatusBadRequest, "name muito longo: máximo 120 caracteres."},
		{"number too long", http.MethodPost, "/api/v1/accounts", tooLongNumber, http.StatusBadRequest, "number muito longo: máximo 40 caracteres."},
		{"malformed json", http.MethodPost, "/api/v1/accounts", `{`, http.StatusBadRequest, "invalid JSON body"},
		{"update missing", http.MethodPut, "/api/v1/accounts/99", `{"name":"Y"}`, http.StatusNotFound, "Conta não encontrada."},
		{"update unknown project", http.MethodPut, "/api/v1/accounts/1", `{"projectId":99}`, http.StatusUnprocessableEntity, "Projeto 99 não existe."},
		{"update zero project", http.MethodPut, "/api/v1/accounts/1", `{"projectId":0}`, http.StatusBadRequest, "projectId é obrigatório."},
		{"update blank name", http.MethodPut, "/api/v1/accounts/1", `{"name":" "}`, http.StatusBadRequest, "name é obrigatório."},
		{"update malformed json", http.MethodPut, "/api/v1/accounts/1", `{`, http.StatusBadRequest, "invalid JSON body"},
		{"invalid path id", http.MethodPut, "/api/v1/accounts/abc", `{"name":"Y"}`, http.StatusBadRequest, "id must be a positive integer"},
		{"delete missing", http.MethodDelete, "/api/v1/accounts/99", "", http.StatusNotFound, "Conta não encontrada."},
		{"delete invalid path id", http.MethodDelete, "/api/v1/accounts/abc", "", http.StatusBadRequest, "id must be a positive integer"},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			response := request(router, test.method, test.path, test.body)
			if response.Code != test.want {
				t.Fatalf("got %d, want %d (body %s)", response.Code, test.want, response.Body)
			}
			if message := errorBody(t, response); message != test.wantError {
				t.Fatalf("got error %q, want %q", message, test.wantError)
			}
		})
	}

	store.createErr = ErrConflict
	response := request(router, http.MethodPost, "/api/v1/accounts", `{"projectId":7,"name":"Nova"}`)
	if response.Code != http.StatusConflict {
		t.Fatalf("duplicate: got %d", response.Code)
	}
	if message := errorBody(t, response); message != "Conta já existe." {
		t.Fatalf("duplicate error: got %q", message)
	}
	store.createErr = nil

	store.deleteByIDErr = ErrInUse
	response = request(router, http.MethodDelete, "/api/v1/accounts/1", "")
	if response.Code != http.StatusConflict {
		t.Fatalf("in-use delete: got %d", response.Code)
	}
	if message := errorBody(t, response); message != "Conta em uso por lançamentos." {
		t.Fatalf("in-use error: got %q", message)
	}
}

func TestAccountFlatUpdateAndDelete(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store, &fakeProjects{known: map[int64]bool{7: true, 8: true}})
	request(router, http.MethodPost, "/api/v1/accounts", `{"projectId":7,"name":"Principal","number":"123","bank":"Banco","agency":"001"}`)

	response := request(router, http.MethodPut, "/api/v1/accounts/1", `{"name":"  Reserva  ","projectId":8}`)
	if response.Code != http.StatusOK {
		t.Fatalf("update: got %d, body %s", response.Code, response.Body)
	}
	var updated Account
	if err := json.Unmarshal(response.Body.Bytes(), &updated); err != nil {
		t.Fatal(err)
	}
	if updated.ID != 1 || updated.ProjectID != 8 || updated.Name != "Reserva" || updated.Number != "123" {
		t.Fatalf("unexpected updated account: %+v", updated)
	}

	response = request(router, http.MethodPut, "/api/v1/accounts/1", `{}`)
	if response.Code != http.StatusOK {
		t.Fatalf("no-op update: got %d, body %s", response.Code, response.Body)
	}
	if store.accounts[1].Name != "Reserva" {
		t.Fatalf("no-op changed the account: %+v", store.accounts[1])
	}
	if response := request(router, http.MethodPut, "/api/v1/accounts/99", `{}`); response.Code != http.StatusNotFound {
		t.Fatalf("no-op update missing: got %d", response.Code)
	}

	response = request(router, http.MethodPut, "/api/v1/accounts/1", `{"number":" 99 "}`)
	if response.Code != http.StatusOK {
		t.Fatalf("optional update: got %d, body %s", response.Code, response.Body)
	}
	if store.accounts[1].Number != "99" || store.accounts[1].Name != "Reserva" {
		t.Fatalf("unexpected account after optional update: %+v", store.accounts[1])
	}

	if response := request(router, http.MethodDelete, "/api/v1/accounts/1", ""); response.Code != http.StatusNoContent {
		t.Fatalf("delete: got %d", response.Code)
	}
	response = request(router, http.MethodGet, "/api/v1/accounts", "")
	if got, want := response.Body.String(), "[]"; got != want {
		t.Fatalf("list after delete: got %s, want %s", got, want)
	}
	if response := request(router, http.MethodDelete, "/api/v1/accounts/1", ""); response.Code != http.StatusNotFound {
		t.Fatalf("delete again: got %d", response.Code)
	}
}

func TestAccountFlatUpdateProjectLocked(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store, &fakeProjects{known: map[int64]bool{7: true, 8: true}})
	request(router, http.MethodPost, "/api/v1/accounts", `{"projectId":7,"name":"Principal","number":"123","bank":"Banco","agency":"001"}`)
	store.inUse = map[int64]bool{1: true}

	response := request(router, http.MethodPut, "/api/v1/accounts/1", `{"projectId":8}`)
	if response.Code != http.StatusConflict || !strings.Contains(response.Body.String(), "não pode mudar de projeto") {
		t.Fatalf("move in-use account: got %d, body %s", response.Code, response.Body)
	}
	if store.accounts[1].ProjectID != 7 {
		t.Fatalf("project changed: %+v", store.accounts[1])
	}

	response = request(router, http.MethodPut, "/api/v1/accounts/1", `{"projectId":7,"name":"Reserva"}`)
	if response.Code != http.StatusOK {
		t.Fatalf("same project: got %d, body %s", response.Code, response.Body)
	}
}

func TestAccountFlatProjectCheckerOutage(t *testing.T) {
	store := newFakeStore()
	router := newTestRouter(store, &fakeProjects{err: context.DeadlineExceeded})

	response := request(router, http.MethodPost, "/api/v1/accounts", `{"projectId":7,"name":"Caixa"}`)
	if response.Code != http.StatusCreated {
		t.Fatalf("outage create: got %d, body %s", response.Code, response.Body)
	}
}
