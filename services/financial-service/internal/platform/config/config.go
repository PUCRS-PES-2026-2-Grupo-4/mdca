package config

import (
	"fmt"
	"os"
	"time"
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
