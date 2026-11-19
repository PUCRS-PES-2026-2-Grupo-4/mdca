package config

import (
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/storage"
)

type Config struct {
	HTTPPort             string
	DatabaseURL          string
	AuthServiceURL       string
	AuthServiceTime      time.Duration
	ManagementServiceURL string
}

// LoadDatabaseURL returns DATABASE_URL. It is all the migrate command needs,
// so migrations do not depend on the other services' configuration.
func LoadDatabaseURL() (string, error) {
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		return "", fmt.Errorf("DATABASE_URL is required")
	}
	return databaseURL, nil
}

func Load() (Config, error) {
	databaseURL, err := LoadDatabaseURL()
	if err != nil {
		return Config{}, err
	}
	authServiceURL := os.Getenv("AUTH_API_URL")
	if authServiceURL == "" {
		return Config{}, fmt.Errorf("AUTH_API_URL is required")
	}
	port := os.Getenv("HTTP_PORT")
	if port == "" {
		port = "8080"
	}
	timeout := 5 * time.Second
	if raw := os.Getenv("AUTH_SERVICE_TIMEOUT"); raw != "" {
		parsed, err := time.ParseDuration(raw)
		if err != nil {
			return Config{}, fmt.Errorf("AUTH_SERVICE_TIMEOUT must be a duration (e.g. 5s): %w", err)
		}
		timeout = parsed
	}

	managementURL := os.Getenv("MANAGEMENT_SERVICE_URL")
	if managementURL == "" {
		managementURL = "http://localhost:8081"
	}

	return Config{
		HTTPPort:             port,
		DatabaseURL:          databaseURL,
		AuthServiceURL:       authServiceURL,
		AuthServiceTime:      timeout,
		ManagementServiceURL: managementURL,
	}, nil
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
// Load porque só a API precisa dele (o comando de migração não). Sem
// S3_ENDPOINT o armazenamento fica desligado (enabled false) e os anexos
// seguem só com metadados, como antes.
func LoadStorage() (cfg storage.Config, enabled bool, err error) {
	if os.Getenv("S3_ENDPOINT") == "" {
		return storage.Config{}, false, nil
	}
	cfg = storage.Config{
		Endpoint:       os.Getenv("S3_ENDPOINT"),
		PublicEndpoint: os.Getenv("S3_PUBLIC_ENDPOINT"),
		AccessKey:      os.Getenv("S3_ACCESS_KEY"),
		SecretKey:      os.Getenv("S3_SECRET_KEY"),
		Bucket:         os.Getenv("S3_BUCKET"),
		Region:         os.Getenv("S3_REGION"),
	}
	for name, value := range map[string]string{"S3_ACCESS_KEY": cfg.AccessKey, "S3_SECRET_KEY": cfg.SecretKey} {
		if value == "" {
			return storage.Config{}, false, fmt.Errorf("%s is required when S3_ENDPOINT is set", name)
		}
	}
	if cfg.Bucket == "" {
		cfg.Bucket = "attachments"
	}
	if raw := os.Getenv("S3_USE_SSL"); raw != "" {
		useSSL, err := strconv.ParseBool(raw)
		if err != nil {
			return storage.Config{}, false, fmt.Errorf("S3_USE_SSL must be a boolean: %w", err)
		}
		cfg.UseSSL = useSSL
	}
	return cfg, true, nil
}
