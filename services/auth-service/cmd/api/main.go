package main

import (
	"context"
	"log"
	"net/http"
	"os/signal"
	"syscall"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/config"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/database"
	httpserver "github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/http"
)

//	@title			MDCA Auth Service API
//	@version		1.0
//	@description	Authentication, authorization and user management API of the MDCA platform.
//	@description
//	@description	Base path for the versioned endpoints is /api/v1. The liveness probe is served from the root at /health.
//	@BasePath		/
//	@schemes		http https
//	@contact.name	MDCA Team
//
//	@securityDefinitions.apikey	BearerAuth
//	@in							header
//	@name						Authorization
//	@description				JWT access token in the form: Bearer {token}

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}

	db, err := database.Open(cfg.DatabaseURL)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	if err := db.PingContext(ctx); err != nil {
		log.Fatalf("connect to database: %v", err)
	}

	handler, waitBackground, err := httpserver.NewRouter(cfg, db)
	if err != nil {
		log.Fatal(err)
	}

	server := &http.Server{Addr: ":" + cfg.HTTPPort, Handler: handler, ReadHeaderTimeout: 5 * time.Second}
	go func() {
		log.Printf("auth-service listening on :%s", cfg.HTTPPort)
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("serve HTTP: %v", err)
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		log.Printf("shutdown HTTP server: %v", err)
	}
	// Let e-mails already being sent finish, within the same deadline.
	drained := make(chan struct{})
	go func() {
		waitBackground()
		close(drained)
	}()
	select {
	case <-drained:
	case <-shutdownCtx.Done():
		log.Printf("shutdown: gave up waiting for e-mails still being sent")
	}
}
