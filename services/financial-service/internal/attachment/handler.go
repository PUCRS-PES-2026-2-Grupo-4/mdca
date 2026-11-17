package attachment

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"log"
	"mime"
	"mime/multipart"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gabriel-vasile/mimetype"
	"github.com/gin-gonic/gin"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/storage"
)

// MaxFileSize é o tamanho máximo de um anexo (10 MiB).
const MaxFileSize = 10 << 20

// allowedTypes são os tipos aceitos, detectados pelo conteúdo do arquivo e não
// pela extensão ou pelo Content-Type enviado pelo cliente.
var allowedTypes = []string{
	"application/pdf",
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/heic",
	"text/plain",
	"text/csv",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	"application/vnd.oasis.opendocument.text",
	"application/vnd.oasis.opendocument.spreadsheet",
}

type Handler struct {
	store   Store
	objects storage.ObjectStore
}

func NewHandler(store Store, objects storage.ObjectStore) *Handler {
	return &Handler{store: store, objects: objects}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	for _, kind := range []OwnerKind{OwnerTransaction, OwnerBudget} {
		g := rg.Group("/" + string(kind) + "/:id/attachments")
		g.GET("", h.list(kind))
		g.POST("", h.upload(kind))
	}
	g := rg.Group("/attachments")
	g.GET("/:id", h.get)
	g.GET("/:id/content", h.download)
	g.DELETE("/:id", h.delete)
}

func (h *Handler) list(kind OwnerKind) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, ok := parseID(c)
		if !ok {
			return
		}
		attachments, err := h.store.List(c.Request.Context(), Owner{Kind: kind, ID: id})
		if err != nil {
			writeError(c, err)
			return
		}
		c.JSON(http.StatusOK, attachments)
	}
}

func (h *Handler) upload(kind OwnerKind) gin.HandlerFunc {
	return func(c *gin.Context) {
		ownerID, ok := parseID(c)
		if !ok {
			return
		}
		// Folga de 1 MiB para os cabeçalhos do multipart.
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, MaxFileSize+(1<<20))
		header, err := c.FormFile("file")
		if err != nil {
			var tooLarge *http.MaxBytesError
			if errors.As(err, &tooLarge) {
				c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "arquivo maior que 10 MiB"})
				return
			}
			c.JSON(http.StatusBadRequest, gin.H{"error": "envie o arquivo no campo multipart \"file\""})
			return
		}
		if header.Size == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "arquivo vazio"})
			return
		}
		if header.Size > MaxFileSize {
			c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "arquivo maior que 10 MiB"})
			return
		}

		file, err := header.Open()
		if err != nil {
			writeError(c, err)
			return
		}
		defer file.Close()

		contentType, ok := detectType(c, file)
		if !ok {
			return
		}

		owner := Owner{Kind: kind, ID: ownerID}
		a := &Attachment{
			ObjectKey:   objectKey(owner, header.Filename),
			FileName:    sanitizeFileName(header.Filename),
			ContentType: contentType,
			Size:        header.Size,
		}
		owner.assign(a)

		ctx := c.Request.Context()
		if err := h.objects.Put(ctx, a.ObjectKey, file, a.Size, a.ContentType); err != nil {
			writeError(c, err)
			return
		}
		if err := h.store.Create(ctx, a); err != nil {
			// Sem a linha no banco o objeto ficaria órfão no bucket.
			h.removeObject(a.ObjectKey)
			writeError(c, err)
			return
		}
		c.JSON(http.StatusCreated, a)
	}
}

func (h *Handler) get(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	a, err := h.store.Get(c.Request.Context(), id)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, a)
}

func (h *Handler) download(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	a, err := h.store.Get(ctx, id)
	if err != nil {
		writeError(c, err)
		return
	}
	body, err := h.objects.Get(ctx, a.ObjectKey)
	if err != nil {
		writeError(c, err)
		return
	}
	defer body.Close()

	disposition := "attachment"
	if c.Query("inline") == "true" {
		disposition = "inline"
	}
	c.DataFromReader(http.StatusOK, a.Size, a.ContentType, body, map[string]string{
		"Content-Disposition":    mime.FormatMediaType(disposition, map[string]string{"filename": a.FileName}),
		"X-Content-Type-Options": "nosniff",
	})
}

func (h *Handler) delete(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	// O arquivo no storage é removido pelo Cleaner: o trigger da tabela
	// enfileira a chave na mesma transação do delete.
	if err := h.store.Delete(c.Request.Context(), id); err != nil {
		writeError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

// removeObject desfaz um upload cuja linha não chegou a ser criada (esse caso
// não passa pelo trigger de delete).
func (h *Handler) removeObject(key string) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := h.objects.Delete(ctx, key); err != nil {
		log.Printf("attachment: remove orphan object %q: %v", key, err)
	}
}

// detectType identifica o tipo pelo conteúdo e volta o arquivo ao início.
func detectType(c *gin.Context, file multipart.File) (string, bool) {
	mt, err := mimetype.DetectReader(file)
	if err != nil {
		writeError(c, err)
		return "", false
	}
	if _, err := file.Seek(0, 0); err != nil {
		writeError(c, err)
		return "", false
	}
	for m := mt; m != nil; m = m.Parent() {
		if m.Is("application/octet-stream") {
			break
		}
		for _, allowed := range allowedTypes {
			if m.Is(allowed) {
				return allowed, true
			}
		}
	}
	c.JSON(http.StatusUnsupportedMediaType, gin.H{
		"error": "tipo de arquivo não permitido: " + mt.String() + " (aceitos: PDF, imagens, texto/CSV e planilhas/documentos Office ou OpenDocument)",
	})
	return "", false
}

// objectKey gera uma chave única; o nome original fica só no banco.
func objectKey(owner Owner, fileName string) string {
	buf := make([]byte, 16)
	_, _ = rand.Read(buf)
	ext := strings.ToLower(filepath.Ext(fileName))
	if len(ext) > 10 || strings.ContainsAny(ext, "/\\") {
		ext = ""
	}
	return string(owner.Kind) + "/" + strconv.FormatInt(owner.ID, 10) + "/" + hex.EncodeToString(buf) + ext
}

// sanitizeFileName tira caminhos e caracteres de controle e limita o tamanho
// ao da coluna file_name.
func sanitizeFileName(name string) string {
	name = filepath.Base(strings.ReplaceAll(name, "\\", "/"))
	name = strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f {
			return -1
		}
		return r
	}, name)
	name = strings.TrimSpace(name)
	if name == "" || name == "." || name == "/" {
		return "anexo"
	}
	for utf8.RuneCountInString(name) > 255 {
		_, size := utf8.DecodeLastRuneInString(name)
		name = name[:len(name)-size]
	}
	return name
}

func parseID(c *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "id inválido"})
		return 0, false
	}
	return id, true
}

func writeError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotFound), errors.Is(err, storage.ErrObjectNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": ErrNotFound.Error()})
	case errors.Is(err, ErrOwnerNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
	default:
		log.Printf("attachment: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "erro interno do servidor"})
	}
}
