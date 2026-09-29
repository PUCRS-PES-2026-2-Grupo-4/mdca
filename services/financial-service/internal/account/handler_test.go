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
	accounts map[int64]Account
	nextID   int64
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
		{"empty patch", http.MethodPatch, path+"/1", `{}`, http.StatusBadRequest},
		{"blank patch", http.MethodPatch, path+"/1", `{"name":" "}`, http.StatusBadRequest},
		{"missing account", http.MethodPatch, path+"/1", `{"name":"X"}`, http.StatusNotFound},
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
