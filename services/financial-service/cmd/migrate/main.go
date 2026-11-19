package main

import (
	"context"
	"fmt"
	"log"
	"os"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/config"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/internal/platform/database"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/financial-service/migrations"
	"github.com/uptrace/bun/migrate"
)

func main() {
	if len(os.Args) != 2 {
		log.Fatal("usage: go run ./cmd/migrate [up|down]")
	}
	databaseURL, err := config.LoadDatabaseURL()
	if err != nil {
		log.Fatal(err)
	}
	db, err := database.Open(databaseURL)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	ctx := context.Background()
	migrator := migrate.NewMigrator(db, migrations.Migrations)
	if err := migrator.Init(ctx); err != nil {
		log.Fatal(err)
	}

	switch os.Args[1] {
	case "up":
		group, err := migrator.Migrate(ctx)
		if err != nil {
			log.Fatal(err)
		}
		if group == nil || group.IsZero() {
			fmt.Println("no pending migrations")
			return
		}
		fmt.Printf("migration group applied: %s\n", group)
	case "down":
		group, err := migrator.Rollback(ctx)
		if err != nil {
			log.Fatal(err)
		}
		if group == nil || group.IsZero() {
			fmt.Println("no migration group to roll back")
			return
		}
		fmt.Printf("migration group rolled back: %s\n", group)
	default:
		log.Fatalf("unknown command %q; use up or down", os.Args[1])
	}
}
