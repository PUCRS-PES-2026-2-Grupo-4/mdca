package attachment

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"testing"

	"github.com/gin-gonic/gin"
)

type fakeStore struct {
	transactions map[int64]bool
	attachments  map[int64]Attachment
	nextID       int64
}

func newFakeStore() *fakeStore {
	return &fakeStore{
		transactions: map[int64]bool{87: true, 90: true, 91: true},
		attachments:  map[int64]Attachment{},
		nextID:       1,
	}
}

func (s *fakeStore) ExistsTransaction(_ context.Context, txID int64) (bool, error) {
	return s.transactions[txID], nil
}

func (s *fakeStore) Create(_ context.Context, att *Attachment) error {
	att.ID = s.nextID
	s.nextID++
	s.attachments[att.ID] = *att
	return nil
}

func (s *fakeStore) Get(_ context.Context, id int64) (*Attachment, error) {
	a, ok := s.attachments[id]
	if !ok {
		return nil, ErrNotFound
	}
	return &a, nil
}

func (s *fakeStore) Delete(_ context.Context, id int64) error {
	if _, ok := s.attachments[id]; !ok {
		return ErrNotFound
	}
	delete(s.attachments, id)
	return nil
}

func (s *fakeStore) seed(txID int64, name string) Attachment {
	att := Attachment{ID: s.nextID, TransactionID: &txID, Name: name, URL: ""}
	s.nextID++
	s.attachments[att.ID] = att
	return att
}

func (s *fakeStore) forTransaction(txID int64) []Attachment {
	out := []Attachment{}
	for _, a := range s.attachments {
		if a.TransactionID != nil && *a.TransactionID == txID {
			out = append(out, a)
		}
	}
	return out
}

func newTestRouter(store Store) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	NewHandler(store).RegisterRoutes(r.Group("/api/v1"))
	return r
}

func do(r http.Handler, method, path string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, nil)
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

type part struct {
	field       string
	filename    string
	contentType string
	data        []byte
}

func doMultipart(r http.Handler, method, path string, parts []part) *httptest.ResponseRecorder {
	var buf bytes.Buffer
	w := multipart.NewWriter(&buf)
	for _, p := range parts {
		h := make(textproto.MIMEHeader)
		h.Set("Content-Disposition", fmt.Sprintf(`form-data; name="%s"; filename="%s"`, p.field, p.filename))
		if p.contentType != "" {
			h.Set("Content-Type", p.contentType)
		}
		fw, err := w.CreatePart(h)
		if err != nil {
			panic(err)
		}
		if _, err := fw.Write(p.data); err != nil {
			panic(err)
		}
	}
	if err := w.Close(); err != nil {
		panic(err)
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", w.FormDataContentType())
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

func errorBody(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var body struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode error body %q: %v", rec.Body.String(), err)
	}
	return body.Error
}

func pdfPart(filename string) part {
	return part{
		field:       "file",
		filename:    filename,
		contentType: "application/pdf",
		data:        []byte("%PDF-1.4 conteúdo"),
	}
}

func TestCreateAttachmentPDF(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)

	rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{pdfPart("nota.pdf")})
	if rec.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201 (body %s)", rec.Code, rec.Body)
	}
	if rec.Body.String() != `{"id":1,"name":"nota.pdf","url":""}` {
		t.Fatalf("body %s", rec.Body)
	}
	if got := store.forTransaction(87); len(got) != 1 || got[0].Name != "nota.pdf" || got[0].URL != "" {
		t.Fatalf("persisted %+v", got)
	}
}

func TestCreateAttachmentPNGAndJPG(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)

	png := []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D}
	jpg := []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01}
	cases := []struct {
		filename, contentType string
		data                  []byte
	}{
		{"foto.png", "image/png", png},
		{"foto.jpg", "image/jpeg", jpg},
	}
	for _, tc := range cases {
		rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{
			{field: "file", filename: tc.filename, contentType: tc.contentType, data: tc.data},
		})
		if rec.Code != http.StatusCreated {
			t.Fatalf("%s: got %d, body %s", tc.filename, rec.Code, rec.Body)
		}
		var dto struct {
			ID   int64  `json:"id"`
			Name string `json:"name"`
			URL  string `json:"url"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &dto); err != nil {
			t.Fatal(err)
		}
		if dto.Name != tc.filename || dto.URL != "" {
			t.Fatalf("%s: unexpected dto %+v", tc.filename, dto)
		}
	}
	if got := store.forTransaction(87); len(got) != 2 {
		t.Fatalf("expected 2 persisted, got %d", len(got))
	}
}

func TestCreateAttachmentFallsBackToHeaderType(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)

	// Unsniffable binary content → application/octet-stream → the part's
	// declared Content-Type decides.
	data := []byte{0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07}
	rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{
		{field: "file", filename: "binario.pdf", contentType: "application/pdf", data: data},
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("got %d, body %s", rec.Code, rec.Body)
	}
}

func TestCreateAttachmentValidation(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)

	oversize := make([]byte, maxUploadSize+1)
	copy(oversize, "%PDF-1.4")

	cases := []struct {
		name  string
		path  string
		parts []part
		want  int
		msg   string
	}{
		{
			"invalid transaction id",
			"/api/v1/transactions/abc/attachments",
			[]part{pdfPart("nota.pdf")},
			http.StatusBadRequest,
			msgInvalidID,
		},
		{
			"missing file field",
			"/api/v1/transactions/87/attachments",
			nil,
			http.StatusBadRequest,
			msgInvalidFile,
		},
		{
			"unsupported type",
			"/api/v1/transactions/87/attachments",
			[]part{{field: "file", filename: "planilha.csv", contentType: "text/csv", data: []byte("a,b")}},
			http.StatusBadRequest,
			msgUnsupportedType,
		},
		{
			"bigger than 5 MB",
			"/api/v1/transactions/87/attachments",
			[]part{{field: "file", filename: "grande.pdf", contentType: "application/pdf", data: oversize}},
			http.StatusBadRequest,
			msgTooLarge,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := doMultipart(r, http.MethodPost, tc.path, tc.parts)
			if rec.Code != tc.want {
				t.Fatalf("got %d, want %d (body %s)", rec.Code, tc.want, rec.Body)
			}
			if got := errorBody(t, rec); got != tc.msg {
				t.Fatalf("error %q, want %q", got, tc.msg)
			}
			if n := len(store.forTransaction(87)); n != 0 {
				t.Fatalf("nothing must be persisted, got %d rows", n)
			}
		})
	}
}

func TestCreateAttachmentExactlyFiveMegabytes(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)

	data := make([]byte, maxUploadSize)
	copy(data, "%PDF-1.4")

	rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{
		{field: "file", filename: "limite.pdf", contentType: "application/pdf", data: data},
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("exactly 5 MB: got %d, body %s", rec.Code, rec.Body)
	}
	if got := store.forTransaction(87); len(got) != 1 {
		t.Fatalf("expected 1 persisted, got %d", len(got))
	}
}

func TestCreateAttachmentUnknownTransaction(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)

	rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/9999/attachments", []part{pdfPart("nota.pdf")})
	if rec.Code != http.StatusNotFound {
		t.Fatalf("got %d, want 404 (body %s)", rec.Code, rec.Body)
	}
	if got := errorBody(t, rec); got != "Lançamento não encontrado." {
		t.Fatalf("error %q", got)
	}
	if len(store.attachments) != 0 {
		t.Fatalf("nothing must be persisted")
	}
}

func TestCreateAttachmentSanitizesName(t *testing.T) {
	cases := []struct {
		filename, want string
	}{
		{"nota.pdf", "nota.pdf"},
		{"/pasta/tmp/nota.pdf", "nota.pdf"},
		{"", "arquivo"},
	}
	for _, tc := range cases {
		t.Run(tc.filename, func(t *testing.T) {
			store := newFakeStore()
			r := newTestRouter(store)

			rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{
				{field: "file", filename: tc.filename, contentType: "application/pdf", data: []byte("%PDF-1.4")},
			})
			if rec.Code != http.StatusCreated {
				t.Fatalf("got %d, body %s", rec.Code, rec.Body)
			}
			var dto struct {
				Name string `json:"name"`
				URL  string `json:"url"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &dto); err != nil {
				t.Fatal(err)
			}
			if dto.Name != tc.want || dto.URL != "" {
				t.Fatalf("got %+v, want name %q url \"\"", dto, tc.want)
			}
		})
	}
}

func TestDeleteAttachment(t *testing.T) {
	store := newFakeStore()
	att := store.seed(91, "recibo.pdf")
	r := newTestRouter(store)

	rec := do(r, http.MethodDelete, fmt.Sprintf("/api/v1/transactions/91/attachments/%d", att.ID))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("got %d, want 204 (body %s)", rec.Code, rec.Body)
	}
	if got := store.forTransaction(91); len(got) != 0 {
		t.Fatalf("attachment must be gone, got %+v", got)
	}
}

func TestDeleteAttachmentNotFound(t *testing.T) {
	store := newFakeStore()
	att := store.seed(91, "recibo.pdf")
	r := newTestRouter(store)

	cases := []struct {
		name, path string
		want       int
		msg        string
	}{
		{"unknown attachment", "/api/v1/transactions/91/attachments/999", http.StatusNotFound, ErrNotFound.Error()},
		{"another transaction", "/api/v1/transactions/90/attachments/1", http.StatusNotFound, ErrNotFound.Error()},
		{"invalid transaction id", "/api/v1/transactions/abc/attachments/1", http.StatusBadRequest, msgInvalidID},
		{"invalid attachment id", "/api/v1/transactions/91/attachments/abc", http.StatusBadRequest, msgInvalidID},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := do(r, http.MethodDelete, tc.path)
			if rec.Code != tc.want {
				t.Fatalf("got %d, want %d (body %s)", rec.Code, tc.want, rec.Body)
			}
			if got := errorBody(t, rec); got != tc.msg {
				t.Fatalf("error %q, want %q", got, tc.msg)
			}
		})
	}
	if got := store.forTransaction(91); len(got) != 1 || got[0].ID != att.ID {
		t.Fatalf("attachment must survive failed deletes, got %+v", got)
	}
}
