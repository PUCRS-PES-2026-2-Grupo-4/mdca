package attachment

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log"
	"mime/multipart"
	"net/http"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/storage"
)

// Upload limits and accepted MIME types, pinned by the frontend mock
// (services/frontend/src/mocks/handlers/anexos.ts).
const (
	maxUploadSize = 5 * 1024 * 1024
	sniffSize     = 512
	// maxNameLength matches attachments.name VARCHAR(255) (characters, not bytes).
	maxNameLength = 255
)

const (
	msgInvalidFile     = `Envie o arquivo no campo "file".`
	msgUnsupportedType = "O conteúdo do arquivo não é um PDF, PNG ou JPG válido."
	msgWrongExtension  = "A extensão do arquivo não corresponde ao conteúdo. Envie PDF, PNG ou JPG."
	msgTooLarge        = "Arquivo maior que 5 MB."
	msgNameTooLong     = "Nome do arquivo muito longo (máx. 255 caracteres)."
	msgNoTransaction   = "Lançamento não encontrado."
	msgInvalidID       = "id inválido"
)

// acceptedContentTypes maps each accepted (sniffed) type to the file name
// extensions that may carry it, lower case.
var acceptedContentTypes = map[string][]string{
	"application/pdf": {".pdf"},
	"image/png":       {".png"},
	"image/jpeg":      {".jpg", ".jpeg"},
}

type Handler struct {
	store   Store
	objects storage.ObjectStore
}

// NewHandler builds the handler. With objects nil (storage not configured) it
// keeps the metadata-only behaviour: nothing is stored and url is "".
func NewHandler(store Store, objects storage.ObjectStore) *Handler {
	return &Handler{store: store, objects: objects}
}

// upload is a validated file, already read into memory (at most 5 MB).
type upload struct {
	name        string
	contentType string
	data        []byte
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.POST("/transactions/:id/attachments", h.create)
	rg.DELETE("/transactions/:id/attachments/:attachmentId", h.delete)
}

// create ports the mock POST /transactions/:id/attachments: multipart upload on
// field `file`. The bytes go to the object store; the response url is a
// presigned link (see storage.DownloadURLTTL).
// @Summary Anexa um arquivo a um lançamento
// @Description multipart/form-data no campo file; PDF, PNG ou JPG de até 5 MB. url é um link de download temporário ("" sem armazenamento configurado).
// @Tags attachments
// @Accept multipart/form-data
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Param file formData file true "Arquivo (PDF, PNG ou JPG, até 5 MB)"
// @Success 201 {object} finance.AttachmentDTO
// @Failure 400 {object} finance.ErrorResponse
// @Failure 404 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/{id}/attachments [post]
func (h *Handler) create(c *gin.Context) {
	txID, ok := parseID(c, "id")
	if !ok {
		return
	}
	exists, err := h.store.ExistsTransaction(c.Request.Context(), txID)
	if err != nil {
		writeError(c, err)
		return
	}
	if !exists {
		c.JSON(http.StatusNotFound, gin.H{"error": msgNoTransaction})
		return
	}
	up, ok := h.readUpload(c)
	if !ok {
		return
	}

	ctx := c.Request.Context()
	if h.objects == nil {
		att := &Attachment{TransactionID: &txID, Name: up.name, URL: ""}
		if err := h.store.Create(ctx, att); err != nil {
			writeError(c, err)
			return
		}
		c.JSON(http.StatusCreated, finance.AttachmentDTO{ID: att.ID, Name: att.Name, URL: ""})
		return
	}

	key := objectKey(txID, up.name)
	size := int64(len(up.data))
	if err := h.objects.Put(ctx, key, bytes.NewReader(up.data), size, up.contentType); err != nil {
		writeError(c, err)
		return
	}
	att := &Attachment{TransactionID: &txID, Name: up.name, URL: "", ObjectKey: &key, ContentType: &up.contentType, Size: &size}
	if err := h.store.Create(ctx, att); err != nil {
		// Without the row the object would be orphaned (the delete trigger
		// never sees it), so undo the upload here.
		h.removeObject(key)
		writeError(c, err)
		return
	}
	url, err := h.objects.DownloadURL(ctx, key, att.Name)
	if err != nil {
		// The file is stored; the link is regenerated on every read.
		log.Printf("attachment: %v", err)
	}
	c.JSON(http.StatusCreated, finance.AttachmentDTO{ID: att.ID, Name: att.Name, URL: url})
}

// delete ports the mock DELETE /transactions/:id/attachments/:attachmentId:
// the attachment must exist and belong to the transaction in the path. The
// stored file is removed by the Cleaner: a trigger queues its key in the same
// transaction as the row delete (this also covers ON DELETE CASCADE).
// @Summary Remove um anexo de um lançamento
// @Tags attachments
// @Produce json
// @Param id path int true "ID do lançamento" minimum(1)
// @Param attachmentId path int true "ID do anexo" minimum(1)
// @Success 204 "Sem conteúdo"
// @Failure 400 {object} finance.ErrorResponse
// @Failure 404 {object} finance.ErrorResponse
// @Failure 500 {object} finance.ErrorResponse
// @Router /api/v1/transactions/{id}/attachments/{attachmentId} [delete]
func (h *Handler) delete(c *gin.Context) {
	txID, ok := parseID(c, "id")
	if !ok {
		return
	}
	attID, ok := parseID(c, "attachmentId")
	if !ok {
		return
	}
	att, err := h.store.Get(c.Request.Context(), attID)
	if err != nil {
		writeError(c, err)
		return
	}
	if att.TransactionID == nil || *att.TransactionID != txID {
		c.JSON(http.StatusNotFound, gin.H{"error": ErrNotFound.Error()})
		return
	}
	if err := h.store.Delete(c.Request.Context(), attID); err != nil {
		writeError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) removeObject(key string) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := h.objects.Delete(ctx, key); err != nil {
		log.Printf("attachment: remove orphan object %q: %v", key, err)
	}
}

// objectKey is unique per upload; the original name lives only in the row.
func objectKey(txID int64, fileName string) string {
	buf := make([]byte, 16)
	_, _ = rand.Read(buf)
	ext := strings.ToLower(filepath.Ext(fileName))
	if len(ext) > 10 {
		ext = ""
	}
	return fmt.Sprintf("transactions/%d/%s%s", txID, hex.EncodeToString(buf), ext)
}

// readUpload walks the multipart body sequentially, validates the `file` part
// (field → type → extension → name length → size, in the mock's order) and
// returns its contents.
func (h *Handler) readUpload(c *gin.Context) (upload, bool) {
	mr, err := c.Request.MultipartReader()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgInvalidFile})
		return upload{}, false
	}
	for {
		part, err := mr.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": msgInvalidFile})
			return upload{}, false
		}
		if part.FormName() != "file" {
			part.Close()
			continue
		}
		up, ok := validateFile(c, part)
		part.Close()
		return up, ok
	}
	c.JSON(http.StatusBadRequest, gin.H{"error": msgInvalidFile})
	return upload{}, false
}

// validateFile sniffs the first bytes, checks the file name's extension against
// the sniffed type and its length, then enforces the 5 MB cap, in the mock's
// order. The type comes only from the content: the part's declared
// Content-Type is ignored, so unrecognized binaries (application/octet-stream)
// are rejected. A name with a different extension (or none) is rejected too,
// since it is what users see; so is one longer than the column (no truncation).
func validateFile(c *gin.Context, part *multipart.Part) (upload, bool) {
	buf := make([]byte, sniffSize)
	n, err := io.ReadFull(part, buf)
	if err != nil && !errors.Is(err, io.EOF) && !errors.Is(err, io.ErrUnexpectedEOF) {
		writeError(c, fmt.Errorf("read upload: %w", err))
		return upload{}, false
	}
	contentType := http.DetectContentType(buf[:n])
	extensions, ok := acceptedContentTypes[contentType]
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgUnsupportedType})
		return upload{}, false
	}
	name := sanitizeName(part.FileName())
	if !slices.Contains(extensions, strings.ToLower(filepath.Ext(name))) {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgWrongExtension})
		return upload{}, false
	}
	if utf8.RuneCountInString(name) > maxNameLength {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgNameTooLong})
		return upload{}, false
	}

	data := bytes.NewBuffer(buf[:n:n])
	if _, err := io.Copy(data, io.LimitReader(part, int64(maxUploadSize+1-n))); err != nil {
		writeError(c, fmt.Errorf("read upload: %w", err))
		return upload{}, false
	}
	if data.Len() > maxUploadSize {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgTooLarge})
		return upload{}, false
	}
	return upload{name: name, contentType: contentType, data: data.Bytes()}, true
}

// sanitizeName keeps only the base name; an unusable name falls back to
// "arquivo" (the mock stores the browser-supplied name as-is, but here the
// name comes straight from the request, so it is sanitized first). Invalid
// UTF-8 becomes U+FFFD and control characters are dropped first, so the
// name returned (and used in Content-Disposition) is the one Postgres stores.
// Its length is checked afterwards against maxNameLength.
func sanitizeName(filename string) string {
	name := strings.ToValidUTF8(filename, "\uFFFD")
	name = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return -1
		}
		return r
	}, name)
	name = filepath.Base(strings.TrimSpace(name))
	name = strings.TrimSpace(name)
	if name == "" || name == "." || name == ".." {
		return "arquivo"
	}
	return name
}

func parseID(c *gin.Context, param string) (int64, bool) {
	id, err := strconv.ParseInt(c.Param(param), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgInvalidID})
		return 0, false
	}
	return id, true
}

func writeError(c *gin.Context, err error) {
	if errors.Is(err, ErrNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	log.Printf("attachment: %v", err)
	c.JSON(http.StatusInternalServerError, gin.H{"error": "erro interno do servidor"})
}
