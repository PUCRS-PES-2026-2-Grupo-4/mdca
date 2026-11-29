package attachment

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/textproto"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
)

type fakeStore struct {
	transactions map[int64]bool
	attachments  map[int64]Attachment
	nextID       int64
	failCreate   error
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
	if s.failCreate != nil {
		return s.failCreate
	}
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
	key := fmt.Sprintf("transactions/%d/seed-%d", txID, s.nextID)
	att := Attachment{ID: s.nextID, TransactionID: &txID, Name: name, ObjectKey: &key}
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

type fakeObjects struct {
	objects map[string][]byte
	types   map[string]string
}

func newFakeObjects() *fakeObjects {
	return &fakeObjects{objects: map[string][]byte{}, types: map[string]string{}}
}

func (o *fakeObjects) Put(_ context.Context, key string, r io.Reader, size int64, contentType string) error {
	data, err := io.ReadAll(r)
	if err != nil {
		return err
	}
	if int64(len(data)) != size {
		return fmt.Errorf("size %d, read %d", size, len(data))
	}
	o.objects[key] = data
	o.types[key] = contentType
	return nil
}

func (o *fakeObjects) Delete(_ context.Context, key string) error {
	delete(o.objects, key)
	return nil
}

func (o *fakeObjects) DownloadURL(_ context.Context, key, _ string) (string, error) {
	return "https://storage.test/" + key + "?signed", nil
}

func newTestRouter(store Store) *gin.Engine {
	return newTestRouterWith(store, newFakeObjects())
}

func newTestRouterWith(store Store, objects *fakeObjects) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	NewHandler(store, objects).RegisterRoutes(r.Group("/api/v1"))
	return r
}

func signedURL(att Attachment) string {
	return "https://storage.test/" + *att.ObjectKey + "?signed"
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
	// disposition, when set, replaces the generated Content-Disposition
	// (e.g. to send an RFC 2231 filename* with percent-encoded bytes).
	disposition string
}

func doMultipart(r http.Handler, method, path string, parts []part) *httptest.ResponseRecorder {
	var buf bytes.Buffer
	w := multipart.NewWriter(&buf)
	for _, p := range parts {
		h := make(textproto.MIMEHeader)
		disposition := fmt.Sprintf(`form-data; name="%s"; filename="%s"`, p.field, p.filename)
		if p.disposition != "" {
			disposition = p.disposition
		}
		h.Set("Content-Disposition", disposition)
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
	objects := newFakeObjects()
	r := newTestRouterWith(store, objects)

	rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{pdfPart("nota.pdf")})
	if rec.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201 (body %s)", rec.Code, rec.Body)
	}
	got := store.forTransaction(87)
	if len(got) != 1 || got[0].Name != "nota.pdf" || got[0].ObjectKey == nil {
		t.Fatalf("persisted %+v", got)
	}
	att := got[0]
	want := fmt.Sprintf(`{"id":1,"name":"nota.pdf","url":%q}`, signedURL(att))
	if rec.Body.String() != want {
		t.Fatalf("body %s, want %s", rec.Body, want)
	}
	key := *att.ObjectKey
	if !strings.HasPrefix(key, "transactions/87/") || !strings.HasSuffix(key, ".pdf") {
		t.Fatalf("object key %q", key)
	}
	if !bytes.Equal(objects.objects[key], pdfPart("").data) || objects.types[key] != "application/pdf" {
		t.Fatalf("stored object %q (%s)", objects.objects[key], objects.types[key])
	}
	if *att.ContentType != "application/pdf" || *att.Size != int64(len(pdfPart("").data)) {
		t.Fatalf("metadata %s %d", *att.ContentType, *att.Size)
	}
}

func TestCreateAttachmentRowFailureRemovesObject(t *testing.T) {
	store := newFakeStore()
	store.failCreate = errors.New("db down")
	objects := newFakeObjects()
	r := newTestRouterWith(store, objects)

	rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{pdfPart("nota.pdf")})
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("got %d, want 500 (body %s)", rec.Code, rec.Body)
	}
	if len(objects.objects) != 0 {
		t.Fatalf("object must be removed when the row is not created, got %d", len(objects.objects))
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
		if dto.Name != tc.filename || !strings.HasPrefix(dto.URL, "https://storage.test/transactions/87/") {
			t.Fatalf("%s: unexpected dto %+v", tc.filename, dto)
		}
	}
	if got := store.forTransaction(87); len(got) != 2 {
		t.Fatalf("expected 2 persisted, got %d", len(got))
	}
}

func TestCreateAttachmentRejectsUnrecognizedBinary(t *testing.T) {
	// Content that sniffs as application/octet-stream is rejected whatever
	// the part declares.
	cases := []struct {
		name, filename, contentType string
		data                        []byte
	}{
		{"PE as pdf", "nota.pdf", "application/pdf", []byte("MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xff\xff")},
		{"ELF as png", "foto.png", "image/png", []byte("\x7fELF\x02\x01\x01\x00\x00\x00\x00\x00")},
		{"raw bytes as jpeg", "foto.jpg", "image/jpeg", []byte{0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07}},
		{"PDF header not at offset 0", "nota.pdf", "application/pdf", []byte("\x00\x01%PDF-1.4 conteúdo")},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := newFakeStore()
			objects := newFakeObjects()
			r := newTestRouterWith(store, objects)

			rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{
				{field: "file", filename: tc.filename, contentType: tc.contentType, data: tc.data},
			})
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("got %d, want 400 (body %s)", rec.Code, rec.Body)
			}
			if got := errorBody(t, rec); got != msgUnsupportedType {
				t.Fatalf("error %q, want %q", got, msgUnsupportedType)
			}
			if len(store.forTransaction(87)) != 0 || len(objects.objects) != 0 {
				t.Fatal("nothing must be persisted or stored")
			}
		})
	}
}

func TestCreateAttachmentMatchesExtensionCaseInsensitively(t *testing.T) {
	jpg := []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01}
	cases := []struct {
		filename, contentType, wantExt string
		data                           []byte
	}{
		{"doc.PDF", "application/pdf", ".pdf", pdfPart("").data},
		{"foto.jpeg", "image/jpeg", ".jpeg", jpg},
	}
	for _, tc := range cases {
		t.Run(tc.filename, func(t *testing.T) {
			store := newFakeStore()
			r := newTestRouter(store)

			rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{
				{field: "file", filename: tc.filename, contentType: tc.contentType, data: tc.data},
			})
			if rec.Code != http.StatusCreated {
				t.Fatalf("got %d, want 201 (body %s)", rec.Code, rec.Body)
			}
			got := store.forTransaction(87)
			if len(got) != 1 || got[0].Name != tc.filename || !strings.HasSuffix(*got[0].ObjectKey, tc.wantExt) {
				t.Fatalf("persisted %+v (key %s)", got, *got[0].ObjectKey)
			}
		})
	}
}

func TestCreateAttachmentRejectsWrongExtension(t *testing.T) {
	// The name's extension must match the sniffed type, whatever the part declares.
	pdfZip := append([]byte("%PDF-1.4\n"), []byte("PK\x03\x04\x14\x00\x00\x00")...)
	jpg := []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01}
	cases := []struct {
		name, filename, contentType string
		data                        []byte
	}{
		{"pdf+zip named zip", "nota.zip", "application/zip", pdfZip},
		{"jpeg named png", "foto.png", "image/png", jpg},
		{"pdf named jpg", "nota.jpg", "image/jpeg", pdfPart("").data},
		{"no extension", "nota", "application/pdf", pdfPart("").data},
		{"no name", "", "application/pdf", pdfPart("").data},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := newFakeStore()
			objects := newFakeObjects()
			r := newTestRouterWith(store, objects)

			rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{
				{field: "file", filename: tc.filename, contentType: tc.contentType, data: tc.data},
			})
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("got %d, want 400 (body %s)", rec.Code, rec.Body)
			}
			if got := errorBody(t, rec); got != msgWrongExtension {
				t.Fatalf("error %q, want %q", got, msgWrongExtension)
			}
			if len(store.forTransaction(87)) != 0 || len(objects.objects) != 0 {
				t.Fatal("nothing must be persisted or stored")
			}
		})
	}
}

func TestCreateAttachmentStoresDetectedType(t *testing.T) {
	// The stored type comes from the content, not from the part header.
	png := []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D}
	cases := []struct {
		name, filename, contentType, want string
		data                              []byte
	}{
		{"pdf without header", "nota.pdf", "", "application/pdf", pdfPart("").data},
		{"pdf as octet-stream", "nota.pdf", "application/octet-stream", "application/pdf", pdfPart("").data},
		{"png as jpeg", "foto.png", "image/jpeg", "image/png", png},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := newFakeStore()
			objects := newFakeObjects()
			r := newTestRouterWith(store, objects)

			rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{
				{field: "file", filename: tc.filename, contentType: tc.contentType, data: tc.data},
			})
			if rec.Code != http.StatusCreated {
				t.Fatalf("got %d, want 201 (body %s)", rec.Code, rec.Body)
			}
			got := store.forTransaction(87)
			if len(got) != 1 || got[0].ObjectKey == nil {
				t.Fatalf("persisted %+v", got)
			}
			if *got[0].ContentType != tc.want || objects.types[*got[0].ObjectKey] != tc.want {
				t.Fatalf("type %s / %s, want %s", *got[0].ContentType, objects.types[*got[0].ObjectKey], tc.want)
			}
		})
	}
}

func TestCreateAttachmentValidation(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)

	oversize := make([]byte, maxUploadSize+1)
	copy(oversize, "%PDF-1.4")
	objects := newFakeObjects()
	r = newTestRouterWith(store, objects)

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
			if n := len(objects.objects); n != 0 {
				t.Fatalf("nothing must be stored, got %d objects", n)
			}
		})
	}
}

func TestCreateAttachmentExactlyFiveMegabytes(t *testing.T) {
	store := newFakeStore()
	objects := newFakeObjects()
	r := newTestRouterWith(store, objects)

	data := make([]byte, maxUploadSize)
	copy(data, "%PDF-1.4")

	rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{
		{field: "file", filename: "limite.pdf", contentType: "application/pdf", data: data},
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("exactly 5 MB: got %d, body %s", rec.Code, rec.Body)
	}
	got := store.forTransaction(87)
	if len(got) != 1 {
		t.Fatalf("expected 1 persisted, got %d", len(got))
	}
	if !bytes.Equal(objects.objects[*got[0].ObjectKey], data) {
		t.Fatal("stored object differs from the upload")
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
		{" nota.pdf ", "nota.pdf"},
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
			if dto.Name != tc.want || dto.URL == "" {
				t.Fatalf("got %+v, want name %q and a signed url", dto, tc.want)
			}
		})
	}
}

func TestCreateAttachmentNameLength(t *testing.T) {
	a := strings.Repeat("a", 251)
	oversize := make([]byte, maxUploadSize+1)
	copy(oversize, "%PDF-1.4")
	cases := []struct {
		name     string
		filename string // sent as filename="…"
		encoded  string // when set, sent as filename*=UTF-8''… instead
		data     []byte // default: a small PDF
		code     int
		msg      string // error for 400
		saved    string // persisted name for 201; default: filename
	}{
		{name: "exactly 255", filename: a + ".pdf", code: http.StatusCreated},
		{name: "256", filename: a + "a.pdf", code: http.StatusBadRequest, msg: msgNameTooLong},
		{name: "far over", filename: strings.Repeat("a", 300) + ".pdf", code: http.StatusBadRequest, msg: msgNameTooLong},
		// 255 characters but 506 bytes: the column counts characters.
		{name: "multibyte 255", filename: strings.Repeat("ç", 251) + ".pdf", code: http.StatusCreated},
		{name: "multibyte 256", filename: strings.Repeat("ç", 252) + ".pdf", code: http.StatusBadRequest, msg: msgNameTooLong},
		// Counted after the path and surrounding spaces are removed.
		{name: "path not counted", filename: "/" + strings.Repeat("p", 300) + "/" + a + ".pdf", code: http.StatusCreated, saved: a + ".pdf"},
		{name: "surrounding spaces not counted", filename: "  " + a + ".pdf  ", code: http.StatusCreated, saved: a + ".pdf"},
		// An invalid byte becomes one U+FFFD: 250 + 1 + 4 = 255.
		{name: "invalid byte counts as one", encoded: strings.Repeat("a", 250) + "%FF.pdf", code: http.StatusCreated, saved: strings.Repeat("a", 250) + "\uFFFD.pdf"},
		// Precedence: extension first, then name length, then size.
		{name: "too long and wrong extension", filename: strings.Repeat("a", 300) + ".zip", code: http.StatusBadRequest, msg: msgWrongExtension},
		{name: "too long and over 5 MB", filename: strings.Repeat("a", 300) + ".pdf", data: oversize, code: http.StatusBadRequest, msg: msgNameTooLong},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := newFakeStore()
			objects := newFakeObjects()
			r := newTestRouterWith(store, objects)

			p := pdfPart(tc.filename)
			if tc.encoded != "" {
				p.disposition = `form-data; name="file"; filename*=UTF-8''` + tc.encoded
			}
			if tc.data != nil {
				p.data = tc.data
			}
			rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{p})
			if rec.Code != tc.code {
				t.Fatalf("got %d, want %d (body %s)", rec.Code, tc.code, rec.Body)
			}
			if tc.code == http.StatusBadRequest {
				if got := errorBody(t, rec); got != tc.msg {
					t.Fatalf("error %q, want %q", got, tc.msg)
				}
				if len(store.attachments) != 0 || len(objects.objects) != 0 {
					t.Fatalf("nothing must be persisted or stored")
				}
				return
			}
			want := tc.saved
			if want == "" {
				want = tc.filename
			}
			got := store.forTransaction(87)
			if len(got) != 1 || got[0].Name != want {
				t.Fatalf("persisted %+v, want name %q", got, want)
			}
			if n := utf8.RuneCountInString(got[0].Name); n != maxNameLength {
				t.Fatalf("name has %d characters, want %d", n, maxNameLength)
			}
		})
	}
}

func TestCreateAttachmentNameLengthAfterCleanup(t *testing.T) {
	store := newFakeStore()
	r := newTestRouter(store)

	// 251 + 4 characters once the 10 NULs are dropped.
	p := pdfPart("")
	p.disposition = `form-data; name="file"; filename*=UTF-8''` +
		strings.Repeat("a", 251) + strings.Repeat("%00", 10) + ".pdf"
	rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{p})
	if rec.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201 (body %s)", rec.Code, rec.Body)
	}
	if got := store.forTransaction(87); len(got) != 1 || got[0].Name != strings.Repeat("a", 251)+".pdf" {
		t.Fatalf("persisted %+v", got)
	}
}

func TestCreateAttachmentCleansControlAndInvalidBytes(t *testing.T) {
	cases := []struct {
		name, encoded, want string
	}{
		{"nul", "nota%00fiscal.pdf", "notafiscal.pdf"},
		{"line feed", "nota%0Afiscal.pdf", "notafiscal.pdf"},
		{"carriage return", "nota%0D%0Afiscal.pdf", "notafiscal.pdf"},
		{"invalid utf-8", "nota%FF%FEfiscal.pdf", "nota\uFFFDfiscal.pdf"},
		{"only control", "%00%0A", "arquivo"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := newFakeStore()
			r := newTestRouter(store)

			p := pdfPart("")
			p.disposition = `form-data; name="file"; filename*=UTF-8''` + tc.encoded
			rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{p})
			if tc.want == "arquivo" {
				// No extension left: rejected by the extension check.
				if rec.Code != http.StatusBadRequest || errorBody(t, rec) != msgWrongExtension {
					t.Fatalf("got %d (body %s), want 400 %q", rec.Code, rec.Body, msgWrongExtension)
				}
				return
			}
			if rec.Code != http.StatusCreated {
				t.Fatalf("got %d, want 201 (body %s)", rec.Code, rec.Body)
			}
			var dto struct {
				Name string `json:"name"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &dto); err != nil {
				t.Fatal(err)
			}
			got := store.forTransaction(87)
			if dto.Name != tc.want || len(got) != 1 || got[0].Name != tc.want {
				t.Fatalf("response %q, persisted %+v, want %q", dto.Name, got, tc.want)
			}
		})
	}
}

func TestSanitizeName(t *testing.T) {
	cases := []struct {
		in, want string
	}{
		{"nota\x00.pdf", "nota.pdf"},
		{"nota\n.pdf", "nota.pdf"},
		{"\r\nnota.pdf\t", "nota.pdf"},
		{"nota\xff.pdf", "nota\uFFFD.pdf"},
		{"\x00", "arquivo"},
		{strings.Repeat("a", 300) + ".pdf", strings.Repeat("a", 300) + ".pdf"},
	}
	for _, tc := range cases {
		if got := sanitizeName(tc.in); got != tc.want {
			t.Errorf("sanitizeName(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestDeleteAttachment(t *testing.T) {
	store := newFakeStore()
	att := store.seed(91, "recibo.pdf")
	objects := newFakeObjects()
	objects.objects[*att.ObjectKey] = []byte("%PDF")
	r := newTestRouterWith(store, objects)

	rec := do(r, http.MethodDelete, fmt.Sprintf("/api/v1/transactions/91/attachments/%d", att.ID))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("got %d, want 204 (body %s)", rec.Code, rec.Body)
	}
	if got := store.forTransaction(91); len(got) != 0 {
		t.Fatalf("attachment must be gone, got %+v", got)
	}
	// The file is removed by the Cleaner (queued by the delete trigger).
	if len(objects.objects) != 1 {
		t.Fatal("handler must not remove the object directly")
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

func TestCreateAttachmentWithoutStorageKeepsMetadataOnly(t *testing.T) {
	store := newFakeStore()
	gin.SetMode(gin.TestMode)
	r := gin.New()
	NewHandler(store, nil).RegisterRoutes(r.Group("/api/v1"))

	rec := doMultipart(r, http.MethodPost, "/api/v1/transactions/87/attachments", []part{pdfPart("nota.pdf")})
	if rec.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201 (body %s)", rec.Code, rec.Body)
	}
	if rec.Body.String() != `{"id":1,"name":"nota.pdf","url":""}` {
		t.Fatalf("body %s", rec.Body)
	}
	if got := store.forTransaction(87); len(got) != 1 || got[0].URL != "" || got[0].ObjectKey != nil {
		t.Fatalf("persisted %+v", got)
	}
}
