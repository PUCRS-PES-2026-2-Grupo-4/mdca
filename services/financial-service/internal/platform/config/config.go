package config

import (
	"fmt"
	"os"
	"time"
)

type Config struct {
	HTTPPort        string
	DatabaseURL     string
	AuthServiceURL  string
	AuthServiceTime time.Duration
	ManagementServiceURL string
}

func Load() (Config, error) {
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		return Config{}, fmt.Errorf("DATABASE_URL is required")
	}
	authServiceURL := os.Getenv("AUTH_SERVICE_URL")
	if authServiceURL == "" {
		return Config{}, fmt.Errorf("AUTH_SERVICE_URL is required")
	}
	port := os.Getenv("HTTP_PORT")
	if port == "" {
		port = "8080"
	}
	timeout := 5 * time.Second
	if raw := os.Getenv("AUTH_SERVICE_TIMEOUT", "5s"); raw != "" {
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
		HTTPPort:        port,
		DatabaseURL:     databaseURL,
		AuthServiceURL:  authServiceURL,
		AuthServiceTime: timeout,
    ManagementServiceURL: managementURL,
	}, nil
}
