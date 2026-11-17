# Management Service — Development Seed

This document describes the implemented seed flow for local development and tests.

## Why seeding is separate from migrations

- **Migrations are schema history.** They run in every environment and must stay deterministic.
- **Example data is environment-specific.** It must not run in staging/production by accident.
- **Seed can be re-run or skipped on demand** without touching `schema_migrations` or checksums.
- **A failed seed is contained.** The fixture runs inside a single transaction and rolls back on error.

## Implementation

| Piece | Location |
| --- | --- |
| Seed runner | `src/management_service/db/seed.py` |
| SQL fixture | `src/management_service/db/fixtures/mock_data.sql` |
| CLI entry point | `management-seed` (`[project.scripts]`) |
| Compose service | `management-seed` (profile `seed`) |
| Make target | `make seed-management` |

The runner:

1. Reads the fixture as UTF-8.
2. Executes it inside `conn.transaction()`.
3. Refuses to run when `APP_ENV` is not `development`, `dev`, `local` or `test`, unless `--force` is passed.

`management-service` does **not** seed automatically on startup. Run it explicitly after migrations.

## Usage

```bash
# Docker Compose (root): starts db + management-migrate, then seeds
make seed-management

# Equivalent
docker compose --profile seed run --rm management-seed

# Local, after applying migrations
python -m management_service.db.seed

# Override the environment guard (use with care)
python -m management_service.db.seed --force
```

The compose service depends on `management-migrate` completing successfully, so it always runs against the current schema.

## Fixture contents

The fixture inserts, in FK order:

1. `pessoa`
2. `funcionario` (with `tipo`)
3. `educando` (with `status`, `data_ingresso`, `observacoes`)
4. `responsavel`
5. `financiador`
6. `projeto` (explicit ids + sequence `setval`)
7. `atividade` (explicit ids + sequence `setval`)
8. `participacao_pessoa_atividade`
9. `participacao_pessoa_projeto`
10. `responsabilidade`

Project and activity dates are relative to `CURRENT_DATE`, so the example data stays current over time. The fixture removed the former `educando_doenca_cronica` inserts; health notes now live in `educando.observacoes`.

## Rules

- **Never put example data in `db/migrations/`.**
- **Keep FK order** when adding new records.
- **Run on a clean development database.** The fixture uses plain `INSERT`s; a duplicate key aborts and rolls back the whole seed.
- **Do not enable seeding in production.** The `APP_ENV` guard and the opt-in Compose profile are the safeguards.
- **Keep it small.** The fixture exists to test list/detail screens, not to simulate production volume.
- **No secrets.** Only fictional data belongs in the fixture.
