package attachment

import (
	"errors"
	"fmt"
	"io"
	"log"
	"mime"
	"mime/multipart"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/finance"
)

// Upload limits and accepted MIME types, pinned by the frontend mock
// (services/frontend/src/mocks/handlers/anexos.ts).
const (
	maxUploadSize = 5 * 1024 * 1024
	sniffSize     = 512
)

const (
	msgInvalidFile     = `Envie o arquivo no campo "file".`
	msgUnsupportedType = "Tipo de arquivo não aceito. Envie PDF, PNG ou JPG."
	msgTooLarge        = "Arquivo maior que 5 MB."
	msgNoTransaction   = "Lançamento não encontrado."
	msgInvalidID       = "id inválido"
)

var acceptedContentTypes = map[string]struct{}{
	"application/pdf": {},
	"image/png":       {},
	"image/jpeg":      {},
}

type Handler struct {
	store Store
}

func NewHandler(store Store) *Handler {
	return &Handler{store: store}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	rg.POST("/transactions/:id/attachments", h.create)
	rg.DELETE("/transactions/:id/attachments/:attachmentId", h.delete)
}

// create ports the mock POST /transactions/:id/attachments: multipart upload on
// field `file`, metadata only (no bytes stored, url always "").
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
	name, ok := h.readUpload(c)
	if !ok {
		return
	}
	att := &Attachment{TransactionID: &txID, Name: name, URL: ""}
	if err := h.store.Create(c.Request.Context(), att); err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusCreated, finance.AttachmentDTO{ID: att.ID, Name: att.Name, URL: ""})
}

// delete ports the mock DELETE /transactions/:id/attachments/:attachmentId:
// the attachment must exist and belong to the transaction in the path.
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

// readUpload walks the multipart body sequentially, validates the `file` part
// (field → type → size, in the mock's order) and returns the stored name.
func (h *Handler) readUpload(c *gin.Context) (string, bool) {
	mr, err := c.Request.MultipartReader()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgInvalidFile})
		return "", false
	}
	for {
		part, err := mr.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": msgInvalidFile})
			return "", false
		}
		if part.FormName() != "file" {
			part.Close()
			continue
		}
		name, ok := validateFile(c, part)
		part.Close()
		return name, ok
	}
	c.JSON(http.StatusBadRequest, gin.H{"error": msgInvalidFile})
	return "", false
}

// validateFile sniffs the first bytes, then enforces the 5 MB cap. The type
// check runs before the size check, like the mock.
func validateFile(c *gin.Context, part *multipart.Part) (string, bool) {
	buf := make([]byte, sniffSize)
	n, err := io.ReadFull(part, buf)
	if err != nil && !errors.Is(err, io.EOF) && !errors.Is(err, io.ErrUnexpectedEOF) {
		writeError(c, fmt.Errorf("read upload: %w", err))
		return "", false
	}
	contentType := http.DetectContentType(buf[:n])
	if contentType == "application/octet-stream" {
		contentType = part.Header.Get("Content-Type")
	}
	if mediaType, _, mErr := mime.ParseMediaType(contentType); mErr == nil {
		contentType = mediaType
	}
	if _, ok := acceptedContentTypes[contentType]; !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgUnsupportedType})
		return "", false
	}

	total := int64(n)
	rest, err := io.Copy(io.Discard, io.LimitReader(part, int64(maxUploadSize+1)-total))
	if err != nil {
		writeError(c, fmt.Errorf("read upload: %w", err))
		return "", false
	}
	total += rest
	if total > maxUploadSize {
		c.JSON(http.StatusBadRequest, gin.H{"error": msgTooLarge})
		return "", false
	}
	return sanitizeName(part.FileName()), true
}

// sanitizeName keeps only the base name; an unusable name falls back to
// "arquivo" (the mock stores the browser-supplied name as-is, but here the
// name comes straight from the request, so it is sanitized first).
func sanitizeName(filename string) string {
	name := filepath.Base(strings.TrimSpace(filename))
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
