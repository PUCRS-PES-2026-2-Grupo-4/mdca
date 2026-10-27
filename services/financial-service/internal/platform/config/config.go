package config

import (
	"fmt"
	"os"
)

type Config struct {
	HTTPPort             string
	DatabaseURL          string
	ManagementServiceURL string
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
	managementURL := os.Getenv("MANAGEMENT_SERVICE_URL")
	if managementURL == "" {
		managementURL = "http://localhost:8081"
	}
	return Config{HTTPPort: port, DatabaseURL: databaseURL, ManagementServiceURL: managementURL}, nil
}
