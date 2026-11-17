package attachment

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/storage"
)

var pdfContent = []byte("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n")

type fakeStore struct {
	attachments map[int64]Attachment
	nextID      int64
	failCreate  error
}

func newFakeStore() *fakeStore {
	return &fakeStore{attachments: map[int64]Attachment{}, nextID: 1}
}

func (s *fakeStore) List(_ context.Context, owner Owner) ([]Attachment, error) {
	out := []Attachment{}
	for id := int64(1); id < s.nextID; id++ {
		a, ok := s.attachments[id]
		if !ok {
			continue
		}
		ownerID := a.TransactionID
		if owner.Kind == OwnerBudget {
			ownerID = a.BudgetID
		}
		if ownerID != nil && *ownerID == owner.ID {
			out = append(out, a)
		}
	}
	return out, nil
}

func (s *fakeStore) Get(_ context.Context, id int64) (*Attachment, error) {
	a, ok := s.attachments[id]
	if !ok {
		return nil, ErrNotFound
	}
	return &a, nil
}

func (s *fakeStore) Create(_ context.Context, a *Attachment) error {
	if s.failCreate != nil {
		return s.failCreate
	}
	a.ID = s.nextID
	s.nextID++
	s.attachments[a.ID] = *a
	return nil
}

func (s *fakeStore) Delete(_ context.Context, id int64) error {
	if _, ok := s.attachments[id]; !ok {
		return ErrNotFound
	}
	delete(s.attachments, id)
	return nil
}

type fakeObjects struct {
	objects map[string][]byte
}

func (o *fakeObjects) Put(_ context.Context, key string, r io.Reader, _ int64, _ string) error {
	data, err := io.ReadAll(r)
	if err != nil {
		return err
	}
	o.objects[key] = data
	return nil
}

func (o *fakeObjects) Get(_ context.Context, key string) (io.ReadCloser, error) {
	data, ok := o.objects[key]
	if !ok {
		return nil, storage.ErrObjectNotFound
	}
	return io.NopCloser(bytes.NewReader(data)), nil
}

func (o *fakeObjects) Delete(_ context.Context, key string) error {
	delete(o.objects, key)
	return nil
}

func setup() (*gin.Engine, *fakeStore, *fakeObjects) {
	gin.SetMode(gin.TestMode)
	store := newFakeStore()
	objects := &fakeObjects{objects: map[string][]byte{}}
	r := gin.New()
	NewHandler(store, objects).RegisterRoutes(r.Group("/api/v1"))
	return r, store, objects
}

func upload(r http.Handler, path, fileName string, content []byte) *httptest.ResponseRecorder {
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	part, _ := w.CreateFormFile("file", fileName)
	_, _ = part.Write(content)
	_ = w.Close()
	req := httptest.NewRequest(http.MethodPost, path, &body)
	req.Header.Set("Content-Type", w.FormDataContentType())
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

func do(r http.Handler, method, path string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(method, path, nil))
	return rec
}

func TestUploadListDownloadDelete(t *testing.T) {
	r, store, objects := setup()

	rec := upload(r, "/api/v1/transactions/7/attachments", "nota fiscal.pdf", pdfContent)
	if rec.Code != http.StatusCreated {
		t.Fatalf("upload: status %d, body %s", rec.Code, rec.Body)
	}
	var created Attachment
	_ = json.Unmarshal(rec.Body.Bytes(), &created)
	if created.FileName != "nota fiscal.pdf" || created.ContentType != "application/pdf" || created.Size != int64(len(pdfContent)) {
		t.Fatalf("unexpected attachment: %+v", created)
	}
	if created.TransactionID == nil || *created.TransactionID != 7 || created.BudgetID != nil {
		t.Fatalf("wrong owner: %+v", created)
	}
	if strings.Contains(rec.Body.String(), "objectKey") || strings.Contains(rec.Body.String(), "transactions/7/") {
		t.Fatalf("object key leaked in response: %s", rec.Body)
	}
	key := store.attachments[created.ID].ObjectKey
	if !strings.HasPrefix(key, "transactions/7/") || !strings.HasSuffix(key, ".pdf") {
		t.Fatalf("unexpected object key %q", key)
	}
	if !bytes.Equal(objects.objects[key], pdfContent) {
		t.Fatal("stored object differs from upload")
	}

	rec = do(r, http.MethodGet, "/api/v1/transactions/7/attachments")
	var list []Attachment
	_ = json.Unmarshal(rec.Body.Bytes(), &list)
	if rec.Code != http.StatusOK || len(list) != 1 {
		t.Fatalf("list: status %d, body %s", rec.Code, rec.Body)
	}
	rec = do(r, http.MethodGet, "/api/v1/transactions/8/attachments")
	if rec.Body.String() != "[]" {
		t.Fatalf("list of other transaction should be empty, got %s", rec.Body)
	}

	rec = do(r, http.MethodGet, "/api/v1/attachments/1/content")
	if rec.Code != http.StatusOK || !bytes.Equal(rec.Body.Bytes(), pdfContent) {
		t.Fatalf("download: status %d", rec.Code)
	}
	if got := rec.Header().Get("Content-Type"); got != "application/pdf" {
		t.Fatalf("download content type %q", got)
	}
	if got := rec.Header().Get("Content-Disposition"); got != `attachment; filename="nota fiscal.pdf"` {
		t.Fatalf("download disposition %q", got)
	}

	if rec = do(r, http.MethodDelete, "/api/v1/attachments/1"); rec.Code != http.StatusNoContent {
		t.Fatalf("delete: status %d", rec.Code)
	}
	// A remoção do arquivo fica com o Cleaner (via trigger), não com o handler.
	if len(objects.objects) != 1 {
		t.Fatal("handler must not remove the object directly")
	}
	if rec = do(r, http.MethodGet, "/api/v1/attachments/1"); rec.Code != http.StatusNotFound {
		t.Fatalf("get after delete: status %d", rec.Code)
	}
	if rec = do(r, http.MethodDelete, "/api/v1/attachments/1"); rec.Code != http.StatusNotFound {
		t.Fatalf("second delete: status %d", rec.Code)
	}
}

func TestUploadToBudget(t *testing.T) {
	r, _, _ := setup()
	rec := upload(r, "/api/v1/budgets/3/attachments", "orcamento.pdf", pdfContent)
	var created Attachment
	_ = json.Unmarshal(rec.Body.Bytes(), &created)
	if rec.Code != http.StatusCreated || created.BudgetID == nil || *created.BudgetID != 3 || created.TransactionID != nil {
		t.Fatalf("status %d, attachment %+v", rec.Code, created)
	}
}

func TestUploadRejectsDisallowedType(t *testing.T) {
	r, _, objects := setup()
	// Um executável renomeado para .pdf continua sendo recusado: o tipo vem do conteúdo.
	rec := upload(r, "/api/v1/transactions/1/attachments", "fatura.pdf", []byte("MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xff\xff"))
	if rec.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("status %d, body %s", rec.Code, rec.Body)
	}
	if len(objects.objects) != 0 {
		t.Fatal("rejected file must not be stored")
	}
}

func TestUploadRejectsTooLarge(t *testing.T) {
	r, _, _ := setup()
	big := append(append([]byte{}, pdfContent...), make([]byte, MaxFileSize)...)
	if rec := upload(r, "/api/v1/transactions/1/attachments", "grande.pdf", big); rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status %d, body %s", rec.Code, rec.Body)
	}
}

func TestUploadValidation(t *testing.T) {
	r, _, _ := setup()
	if rec := upload(r, "/api/v1/transactions/1/attachments", "vazio.pdf", nil); rec.Code != http.StatusBadRequest {
		t.Fatalf("empty file: status %d", rec.Code)
	}
	if rec := do(r, http.MethodPost, "/api/v1/transactions/1/attachments"); rec.Code != http.StatusBadRequest {
		t.Fatalf("missing file: status %d", rec.Code)
	}
	if rec := upload(r, "/api/v1/transactions/abc/attachments", "a.pdf", pdfContent); rec.Code != http.StatusBadRequest {
		t.Fatalf("bad id: status %d", rec.Code)
	}
}

func TestUploadOwnerNotFoundCleansObject(t *testing.T) {
	r, store, objects := setup()
	store.failCreate = ErrOwnerNotFound
	rec := upload(r, "/api/v1/transactions/999/attachments", "a.pdf", pdfContent)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status %d, body %s", rec.Code, rec.Body)
	}
	if len(objects.objects) != 0 {
		t.Fatal("object must be removed when the row cannot be created")
	}
}

func TestUploadInternalErrorCleansObject(t *testing.T) {
	r, store, objects := setup()
	store.failCreate = errors.New("db down")
	if rec := upload(r, "/api/v1/transactions/1/attachments", "a.pdf", pdfContent); rec.Code != http.StatusInternalServerError {
		t.Fatalf("status %d", rec.Code)
	}
	if len(objects.objects) != 0 {
		t.Fatal("object must be removed when the row cannot be created")
	}
}

func TestSanitizeFileName(t *testing.T) {
	cases := map[string]string{
		"../../etc/passwd":       "passwd",
		`C:\Users\x\recibo.pdf`:  "recibo.pdf",
		"nota\x00\nfiscal.pdf":   "notafiscal.pdf",
		"":                       "anexo",
		"   ":                    "anexo",
		strings.Repeat("é", 300): strings.Repeat("é", 255),
	}
	for in, want := range cases {
		if got := sanitizeFileName(in); got != want {
			t.Errorf("sanitizeFileName(%q) = %q, want %q", in, got, want)
		}
	}
}
