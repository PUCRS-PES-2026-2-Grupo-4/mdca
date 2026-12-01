package main

import (
	"context"
	"fmt"
	"log"
	"os"

	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/config"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/platform/database"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/internal/user"
	"github.com/PUCRS-PES-2026-2-Grupo-4/mdca/services/auth-service/migrations"
	"github.com/uptrace/bun/migrate"
	"golang.org/x/crypto/bcrypt"
)

func main() {
	if len(os.Args) != 2 {
		log.Fatal("usage: go run ./cmd/migrate [up|down]")
	}
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	db, err := database.Open(cfg.DatabaseURL)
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
		} else {
			fmt.Printf("migration group applied: %s\n", group)
		}

		// Check if there are any users registered
		count, err := db.NewSelect().Model((*user.User)(nil)).Count(ctx)
		if err != nil {
			log.Fatal(err)
		}
		if count == 0 {
			passwordHash, err := bcrypt.GenerateFromPassword([]byte(cfg.AdminPassword), bcrypt.DefaultCost)
			if err != nil {
				log.Fatal(err)
			}
			admin := &user.User{
				Username:     cfg.AdminUsername,
				Email:        cfg.AdminEmail,
				PasswordHash: string(passwordHash),
				Roles:        []string{"admin"},
				Status:       "active",
			}
			if _, err := db.NewInsert().Model(admin).Exec(ctx); err != nil {
				log.Fatal(err)
			}
			fmt.Printf("admin user created: %s (%s)\n", admin.Username, admin.Email)
		} else {
			fmt.Printf("users already exist (%d users found), skipping admin creation\n", count)
		}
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
