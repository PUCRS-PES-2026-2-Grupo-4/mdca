# ─────────────────────────────────────────────
# MDCA – Root Makefile
# ─────────────────────────────────────────────
# Usage:
#   make install          Install deps for ALL workspaces (Go + npm + Python/uv)
#   make install-go       Install Go module deps only
#   make install-npm      Install npm workspace deps only
#   make install-python   Install Python/uv workspace deps only
#
#   make up               docker compose up (build + detach)
#   make up:prod          Single-server production (prod/, reads prod/.env)
#   make prod-compose-args Print the compose args of up:prod (used by $PROD)
#   make down             docker compose down
#   make build            docker compose build
#   make logs             docker compose logs -f
#   make restart          docker compose down + up
#   make migrate          Apply pending financial-service migrations
#   make migrate-down     Roll back the last financial-service migration group
#   make migrate-auth     Apply pending auth-service migrations
#   make migrate-auth-down Roll back the last auth-service migration group
#   make migrate-management        Apply pending management-service migrations
#   make migrate-management-down   Roll back the last management-service migration
#   make migrate-management-status Show management-service migration status
#   make seed-management  Populate management-service with example data (dev/test only)
#   make seed-financial   Populate financial-service with example data (after seed-management)
#   make db-shell         Open psql in the Compose PostgreSQL container
#   make reset-database   Drop all tables, then run every service's migrations
#   make swagger-auth     Regenerate the auth-service OpenAPI/Swagger spec
#
#   make clean            Remove build artifacts & caches
# ─────────────────────────────────────────────

.PHONY: install install-go install-npm install-python \
        up up\:prod prod-compose-args down build logs restart ps migrate migrate-down migrate-auth migrate-auth-down migrate-management migrate-management-down migrate-management-status seed-management seed-financial db-shell reset-database swagger-auth clean

# ──── Dependencies ──────────────────────────

## Install ALL workspace dependencies
install: install-go install-npm install-python

## Install Go module dependencies (go.work)
install-go:
	@echo "──▶ Installing Go dependencies…"
	go work sync
	go mod download

## Install npm workspace dependencies (package.json workspaces)
install-npm:
	@echo "──▶ Installing npm dependencies…"
	npm install

## Install Python/uv workspace dependencies (pyproject.toml)
install-python:
	@echo "──▶ Installing Python/uv dependencies…"
	uv sync

# ──── Docker Compose ───────────────────────

# prod/.env só existe no servidor de produção (make up:prod exige). Os alvos de dev usam o
# mesmo projeto Compose da prod: recusa antes de chamar o Compose. O `docker compose run`
# recria as dependências com a config de dev (ex.: db com a porta 5432 exposta).
GUARDA_DEV = @test ! -f prod/.env || { echo "prod/.env existe (servidor de produção): $@ recusado; em dev, remova ou renomeie prod/.env"; exit 1; }

## Build and start all containers in detached mode
up:
	$(GUARDA_DEV)
	docker compose up --build -d

## Build and start the single-server production stack (see INSTALL.md)
# CADDY_TLS=cloudflare (prod/.env) precisa do Caddy com o módulo DNS: inclui o override.
PROD_CADDY_TLS = $(shell sed -n 's/^CADDY_TLS=//p' prod/.env 2>/dev/null | tr -d '"'"'"' ')
PROD_COMPOSE_ARGS = --env-file prod/.env -f docker-compose.yml -f prod/docker-compose.prod.yml \
	$(if $(filter cloudflare,$(PROD_CADDY_TLS)),-f prod/docker-compose.caddy-cloudflare.yml)

up\:prod:
	@test -f prod/.env || { echo "prod/.env não existe: cp prod/.env.example prod/.env e preencha"; exit 1; }
	@case "$(or $(PROD_CADDY_TLS),acme)" in acme|internal|cloudflare) ;; *) echo "CADDY_TLS inválido em prod/.env: use acme, internal ou cloudflare"; exit 1;; esac
	docker compose $(PROD_COMPOSE_ARGS) up --build -d

## Print the compose args of up:prod (for $PROD in INSTALL.md)
prod-compose-args:
	@echo $(PROD_COMPOSE_ARGS)

## Stop and remove containers, networks
down:
	$(GUARDA_DEV)
	docker compose down

## Build (or rebuild) images without starting containers
build:
	docker compose build

## Follow container logs
logs:
	docker compose logs -f

## Restart all services (down + up)
restart: down up

## Show running containers
ps:
	docker compose ps

## Apply pending financial-service migrations
migrate:
	$(GUARDA_DEV)
	docker compose run --rm financial-migrate up

## Roll back the last financial-service migration group
migrate-down:
	$(GUARDA_DEV)
	docker compose run --rm financial-migrate down

## Apply pending auth-service migrations
migrate-auth:
	$(GUARDA_DEV)
	docker compose run --rm auth-migrate up

## Roll back the last auth-service migration group
migrate-auth-down:
	$(GUARDA_DEV)
	docker compose run --rm auth-migrate down

## Apply pending management-service migrations
migrate-management:
	$(GUARDA_DEV)
	docker compose run --rm management-migrate up

## Roll back the last management-service migration
migrate-management-down:
	$(GUARDA_DEV)
	docker compose run --rm management-migrate down

## Show management-service migration status
migrate-management-status:
	$(GUARDA_DEV)
	docker compose run --rm management-migrate status

## Populate management-service with example data (development only)
seed-management:
	$(GUARDA_DEV)
	docker compose --profile seed run --rm management-seed

## Populate financial-service with example data (development only; needs seed-management first)
seed-financial:
	$(GUARDA_DEV)
	docker compose up -d --wait db
	docker compose exec -T db sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB" -v ON_ERROR_STOP=1 -q' < services/financial-service/seeds/demo_data.sql

## Open a PostgreSQL shell using the configured Compose credentials
db-shell:
	docker compose exec db sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

## Drop every table (all services share the public schema) and re-run all migrations
reset-database:
	$(GUARDA_DEV)
	@echo "──▶ Resetting database…"
	docker compose up -d --wait db
	docker compose exec db sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB" -v ON_ERROR_STOP=1 -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"'
	docker compose run --rm financial-migrate up
	docker compose run --rm auth-migrate up
	docker compose run --rm management-migrate
	@echo "✔ Database reset"

# ──── API documentation ───────────────────

## Regenerate the auth-service OpenAPI/Swagger spec (services/auth-service/docs)
swagger-auth:
	@echo "──▶ Generating auth-service Swagger docs…"
	go tool swag init -g cmd/api/main.go -d services/auth-service --parseInternal --output services/auth-service/docs
	@echo "✔ Swagger UI: /swagger/index.html"

# ──── Cleanup ──────────────────────────────

## Remove build artifacts and caches
clean:
	@echo "──▶ Cleaning up…"
	rm -rf node_modules services/frontend/node_modules services/frontend/dist
	go clean -cache -modcache
	rm -rf .venv packages/*/.venv services/management-service/.venv
	@echo "✔ Done"
