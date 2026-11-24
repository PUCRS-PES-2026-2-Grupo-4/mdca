package main

import (
	"context"
	"log"
	"net/http"
	"os/signal"
	"syscall"
	"time"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/attachment"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/auth"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/config"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/database"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/storage"
	httpserver "github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/http"
)

// @title MDCA Financial Service API
// @version 1.0
// @description API de contas, categorias e lançamentos financeiros.
// @BasePath /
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

	// Interface nil = armazenamento desligado (anexos só com metadados).
	var objects storage.ObjectStore
	storageCfg, storageEnabled, err := config.LoadStorage()
	if err != nil {
		log.Fatal(err)
	}
	if storageEnabled {
		s3, err := storage.NewS3(storageCfg)
		if err != nil {
			log.Fatal(err)
		}
		if err := s3.EnsureBucket(ctx); err != nil {
			log.Fatalf("prepare attachments bucket: %v", err)
		}
		cleanupInterval, err := config.AttachmentCleanupInterval()
		if err != nil {
			log.Fatal(err)
		}
		go attachment.NewCleaner(db, s3).Run(ctx, cleanupInterval)
		objects = s3
	} else {
		log.Printf("storage: S3_ENDPOINT não definido, anexos ficam só com metadados")
	}

  authClient := auth.NewClient(cfg.AuthServiceURL, cfg.AuthServiceTime)

  server := &http.Server{
    Addr:              ":" + cfg.HTTPPort,
    Handler:           httpserver.NewRouter(db, authClient, cfg.ManagementServiceURL, objects),
    ReadHeaderTimeout: 5 * time.Second,
  }
	go func() {
		log.Printf("financial-service listening on :%s", cfg.HTTPPort)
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
}
