# Management Service Migrations

This service uses a lightweight, versioned migration runner (raw `psycopg`) with a `schema_migrations` tracking table and advisory locks.

## Concepts
- **Versions are timestamps**: `YYYYMMDDHHMMSS_name.{up,down}.sql` (e.g. `20261023143000_add_status_to_projeto.up.sql`). Never reuse versions; timestamps avoid collisions across branches.
- **Migrations are immutable once applied**: if the content of an applied migration changes, the runner will fail with a checksum mismatch. Fix by creating a new migration.
- **One transaction per migration**: DDL/DML run in a transaction by default. If you need non-transactional statements (e.g. `CREATE INDEX CONCURRENTLY`), add `-- no-transaction` at the top and be careful not to mix transactional assumptions.
- **Up only in shared environments**: only roll back locally for development/testing. Never run `down` against staging/prod unless there's a documented recovery plan.

## Initial setup / onboarding
```bash
cp .env.example .env
pip install -e ".[dev]"
python -m management_service.db.migrate up
```
For an existing database that already has the schema from `create_tables.sql`, use `--baseline` once:
```bash
python -m management_service.db.migrate --baseline
```

## Daily workflow
1. `git pull` — if new migrations were added, apply them: `python -m management_service.db.migrate up` (or `make migrate-management` with Compose).
2. Check status: `python -m management_service.db.migrate status`
3. If you see `CHECKSUM_MISMATCH`, stop — the migration file was modified after apply. Do not edit history; re-sync from `main` or reset your local DB.

## Adding a DB change
1. **Create files** (unapplied only):
   ```bash
   touch src/management_service/db/migrations/20261023143000_add_status_to_projeto.up.sql
   touch src/management_service/db/migrations/20261023143000_add_status_to_projeto.down.sql
   ```
2. **Write SQL**: forward in `.up.sql`, exact inverse in `.down.sql`. Use `IF NOT EXISTS`/`IF EXISTS` where safe.
   ```sql
   -- 20261023143000_add_status_to_projeto.up.sql
   ALTER TABLE projeto ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'ativo';
   ```
   ```sql
   -- 20261023143000_add_status_to_projeto.down.sql
   ALTER TABLE projeto DROP COLUMN IF EXISTS status;
   ```
3. **Test locally**:
   ```bash
   python -m management_service.db.migrate up
   python -m management_service.db.migrate down --steps 1
   python -m management_service.db.migrate up
   ```
4. **Commit together** with code that uses the change.

## Inserts (seeds / data)
- **No business/user data** in migrations. Educandos, funcionários, projetos, atividades, participações must not be seeded via migrations.
- **Reference/lookup data only** if the schema depends on it (FK targets, fixed enums/lookups). Make it idempotent:
  ```sql
  INSERT INTO categoria (nome) VALUES ('Alimentação'), ('Educação')
  ON CONFLICT (nome) DO NOTHING;
  ```
  And delete only those rows in `.down.sql` (by natural key).
- **Sensitive/env data**: never in SQL. Bootstrap in app code from env (like auth-service) when the table is empty.
- **Backfills**: separate DDL and data into different migrations when possible. Make data migrations idempotent (`WHERE ... IS NULL`), chunked if large, and note irreversibility in the PR (guarded no-op down).
- **Don't mix with non-transactional migrations**: `CREATE INDEX CONCURRENTLY` with `-- no-transaction` must not do transactional inserts.

## Seeding (dev/test only)
Example data lives outside the migration runner:

- Fixture: `src/management_service/db/fixtures/mock_data.sql`
- Runner: `python -m management_service.db.seed` (or `make seed-management`)
- Compose service: `management-seed`, enabled by the `seed` profile
- Guard: runs only when `APP_ENV` is `development`, `dev`, `local` or `test`; use `--force` to override

The fixture runs in one transaction and depends on the schema being up to date. See
[`services/management-service/management_seeding.md`](../../services/management-service/management_seeding.md)
for details. Never invoke the seed from a migration or from the API startup.

## Collaboration rules
- **Immutable history**: never edit applied migrations. Create a new migration to fix issues.
- **No reordering/renaming** applied versions.
- **Coordinate destructive changes** (`DROP COLUMN`, `SET NOT NULL`, type changes): prefer backward-compatible first (add nullable/default, deploy code, then tighten in a later migration).
- **One logical change per migration**.
- **Long locks**: for large tables, consider `CREATE INDEX CONCURRENTLY` (non-transactional) or split work.
- **Merge conflicts on migrations**: if two branches add different timestamps, both can be applied in order. If you accidentally created a colliding version on an *unapplied* migration, rename it to a newer timestamp before merging.
- **Failed migration**: the transaction is rolled back (if transactional), DB stays at last successful version. Fix forward with a new migration.

## Running in environments
| Environment | How |
|-------------|-----|
| Local dev | `python -m management_service.db.migrate up` |
| Docker Compose (root) | `make migrate-management` or `docker compose run --rm management-migrate up` (auto-runs before service via `service_completed_successfully`) |
| Docker Compose + seed | `make seed-management` (profile `seed`, runs migrations first, dev/test only) |
| CI | Run `up` against ephemeral DB, run tests, optionally verify rollback (`down --steps N && up`) |
| Staging/Prod | Let `management-migrate` run `up` as part of deploy; do not run `down` manually |

## CLI reference
| Command | Description |
|---------|-------------|
| `up` | Apply all pending migrations |
| `down --steps N` | Roll back last N migrations (local only) |
| `status` | Show applied/pending and checksum status |
| `--baseline` | Mark initial migration as applied without executing (existing DBs) |
