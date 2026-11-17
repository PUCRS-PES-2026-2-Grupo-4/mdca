package config

import (
	"fmt"
	"os"
	"strconv"
)

type Config struct {
	HTTPPort            string
	DatabaseURL         string
	JWTSecret           string
	AccessTokenExpires  int
	RefreshTokenExpires int
	AdminUsername       string
	AdminEmail          string
	AdminPassword       string
}

func Load() (Config, error) {
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		return Config{}, fmt.Errorf("DATABASE_URL is required")
	}

	jwtSecret := os.Getenv("JWT_SECRET")
	if jwtSecret == "" {
		return Config{}, fmt.Errorf("JWT_SECRET is required")
	}

	port := os.Getenv("HTTP_PORT")
	if port == "" {
		port = "8082"
	}

	accessExpires, err := envInt("ACCESS_TOKEN_EXPIRES", 900)
	if err != nil {
		return Config{}, err
	}
	refreshExpires, err := envInt("REFRESH_TOKEN_EXPIRES", 86400)
	if err != nil {
		return Config{}, err
	}

	adminUsername := os.Getenv("ADMIN_USERNAME")
	if adminUsername == "" {
		adminUsername = "admin"
	}
	adminEmail := os.Getenv("ADMIN_EMAIL")
	if adminEmail == "" {
		adminEmail = "admin@example.com"
	}
	adminPassword := os.Getenv("ADMIN_PASSWORD")
	if adminPassword == "" {
		adminPassword = "change-me-admin"
	}

	return Config{
		HTTPPort:            port,
		DatabaseURL:         databaseURL,
		JWTSecret:           jwtSecret,
		AccessTokenExpires:  accessExpires,
		RefreshTokenExpires: refreshExpires,
		AdminUsername:       adminUsername,
		AdminEmail:          adminEmail,
		AdminPassword:       adminPassword,
	}, nil
}

func envInt(name string, fallback int) (int, error) {
	value := os.Getenv(name)
	if value == "" {
		return fallback, nil
	}
	parsed, err := strconv.Atoi(value)
	if err != nil || parsed <= 0 {
		return 0, fmt.Errorf("%s must be a positive integer", name)
	}
	return parsed, nil
}
