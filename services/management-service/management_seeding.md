# Management Service - Seeding Strategy (For Testing/Development)

## Why this approach

Migrations are strictly for **schema changes (DDL)**. Data seeding is a separate concern for these reasons:

- **Separation of concerns**: Migrations change structure; seeds change data. Mixing them pollutes migration history and makes rollbacks dangerous.
- **Environment safety**: Business/test data should never run in production. If seeds live in migrations, they'll execute everywhere (staging/prod).
- **Idempotency & safety**: Seed scripts can use `ON CONFLICT DO NOTHING`, check existence, respect FK order, and be disabled per environment. Migrations are designed for forward-only schema evolution with checksum validation.
- **Reproducibility**: A separate seed mechanism can be re-run on demand, skipped entirely in production, or reset independently without touching migration history.
- **Respects validation/business logic**: Seeding through the API respects services and validations. Seeding through a dedicated script gives more control while still being explicit and versioned outside of `db/migrations/`.

## Recommended Architecture

The cleanest pattern (matching `auth-migrate` and `financial-migrate`) is to add a separate `management-seed` service that runs after migrations complete.

### Flow

1. `db` becomes healthy
2. `management-migrate` runs (`python -m management_service.db.migrate up`) and exits successfully
3. `management-seed` runs (`python -m management_service.db.seed`) and exits successfully (idempotent)
4. `management-service` starts and can serve data for GET tests

## Implementation Plan

### 1) Create seed script

Create `src/management_service/db/seed.py` with the following responsibilities:

- Load DB config via `management_service.core.config.settings`
- Connect using `psycopg.connect(settings.database_url)` or the existing connection utilities
- Insert data in **dependency order** (parents before children): `pessoa` → `funcionario`/`educando`/`responsavel` → `financiador` → `projeto` → `atividade` → relationship tables
- Make all inserts idempotent (`ON CONFLICT DO NOTHING` or existence checks)
- Log inserted/skipped counts via `structlog`
- Exit with code 0 on success

Example structure:

```python
from management_service.core.config import settings
from management_service.core.logging import configure_logging, get_logger
import psycopg

logger = get_logger(__name__)

def seed() -> None:
    configure_logging()
    with psycopg.connect(settings.database_url) as conn:
        with conn.cursor() as cur:
            # insert in FK order with ON CONFLICT DO NOTHING
            ...
        conn.commit()
    logger.info("seed_completed")

if __name__ == "__main__":
    seed()
```

### 2) Update package data (if using fixture files)

If loading from JSON/SQL fixtures, update `pyproject.toml`:

```toml
[tool.setuptools.package-data]
management_service = ["db/*.sql", "db/migrations/*.sql", "db/fixtures/*.json", "db/fixtures/*.sql"]
```

Or just inline minimal test data in the script to avoid extra files.

### 3) Add to docker-compose.yml

Add a `management-seed` service mirroring the migrate pattern:

```yaml
  management-seed:
    build:
      context: ./services/management-service
      dockerfile: Dockerfile
    environment:
      <<: *service-environment
    depends_on:
      db:
        condition: service_healthy
      management-migrate:
        condition: service_completed_successfully
    entrypoint: ["python", "-m", "management_service.db.seed"]
    restart: "no"
```

Optionally have `management-service` depend on `management-seed` if you want seeded data guaranteed before the API starts, but it's not strictly necessary for testing GETs (data will be there once seed completes).

### 4) Document usage

Update `README.md` and `docs/migrations-management.md` with a "Dev/Test Data (Seeding)" section explaining this is separate from migrations.

## Rules to Follow

- **Never put business/test data in `db/migrations/`** - only DDL. The migration runner is not a seed runner.
- **Respect foreign keys** - insert in dependency order.
- **Keep it idempotent** - safe to run multiple times without creating duplicates.
- **Dev-only** - do not enable in production. The separate compose service makes this easy to skip.
- **No secrets** - never commit credentials or sensitive data.
- **Minimal data** - only seed enough to test GET endpoints (e.g., 1-2 records per main entity).
- **Don't auto-seed in the API** - avoid putting seeding logic in `main.py` lifespan. It couples runtime with test data and is easy to misconfigure.

## Quick Usage (when implemented)

```bash
# Run everything including seeds
docker compose up --build -d

# Or run seed manually after migrate
docker compose run --rm management-seed

# Local development
python -m management_service.db.seed
```

## Why not alternatives

- **Migrations folder**: Will run in all environments and pollutes schema history.
- **Auto-seed in API lifespan**: Runs on every startup, hard to disable safely, and mixes concerns.
- **Manual SQL each time**: Not reproducible or versioned.
