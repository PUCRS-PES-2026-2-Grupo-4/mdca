package config

import "testing"

func TestLoadReadsAuthAPIURL(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://db")
	t.Setenv("AUTH_API_URL", "http://auth:8082")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.AuthServiceURL != "http://auth:8082" {
		t.Fatalf("AuthServiceURL = %q, want %q", cfg.AuthServiceURL, "http://auth:8082")
	}
}

func TestLoadRequiresAuthAPIURL(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://db")
	t.Setenv("AUTH_API_URL", "")

	if _, err := Load(); err == nil {
		t.Fatal("Load() error = nil, want error when AUTH_API_URL is empty")
	}
}

func TestLoadDatabaseURLIgnoresAuthAPIURL(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://db")
	t.Setenv("AUTH_API_URL", "")

	got, err := LoadDatabaseURL()
	if err != nil {
		t.Fatalf("LoadDatabaseURL() error = %v", err)
	}
	if got != "postgres://db" {
		t.Fatalf("LoadDatabaseURL() = %q, want %q", got, "postgres://db")
	}
}
