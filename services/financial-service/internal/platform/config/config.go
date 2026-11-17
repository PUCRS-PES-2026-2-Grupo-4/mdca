package config

import (
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/storage"
)

type Config struct {
	HTTPPort    string
	DatabaseURL string
}

func Load() (Config, error) {
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		return Config{}, fmt.Errorf("DATABASE_URL is required")
	}
	port := os.Getenv("HTTP_PORT")
	if port == "" {
		port = "8080"
	}
	return Config{HTTPPort: port, DatabaseURL: databaseURL}, nil
}

// AttachmentCleanupInterval é o intervalo do worker que remove do storage os
// arquivos de anexos apagados (padrão 5 min).
func AttachmentCleanupInterval() (time.Duration, error) {
	raw := os.Getenv("ATTACHMENT_CLEANUP_INTERVAL")
	if raw == "" {
		return 5 * time.Minute, nil
	}
	d, err := time.ParseDuration(raw)
	if err != nil || d <= 0 {
		return 0, fmt.Errorf("ATTACHMENT_CLEANUP_INTERVAL must be a positive duration such as 5m: %q", raw)
	}
	return d, nil
}

// LoadStorage lê a configuração do armazenamento de anexos. Fica separado de
// Load porque só a API precisa dele (o comando de migração não).
func LoadStorage() (storage.Config, error) {
	cfg := storage.Config{
		Endpoint:  os.Getenv("S3_ENDPOINT"),
		AccessKey: os.Getenv("S3_ACCESS_KEY"),
		SecretKey: os.Getenv("S3_SECRET_KEY"),
		Bucket:    os.Getenv("S3_BUCKET"),
		Region:    os.Getenv("S3_REGION"),
	}
	for name, value := range map[string]string{"S3_ENDPOINT": cfg.Endpoint, "S3_ACCESS_KEY": cfg.AccessKey, "S3_SECRET_KEY": cfg.SecretKey} {
		if value == "" {
			return storage.Config{}, fmt.Errorf("%s is required", name)
		}
	}
	if cfg.Bucket == "" {
		cfg.Bucket = "attachments"
	}
	if raw := os.Getenv("S3_USE_SSL"); raw != "" {
		useSSL, err := strconv.ParseBool(raw)
		if err != nil {
			return storage.Config{}, fmt.Errorf("S3_USE_SSL must be a boolean: %w", err)
		}
		cfg.UseSSL = useSSL
	}
	return cfg, nil
}
