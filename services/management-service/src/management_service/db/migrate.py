"""Migration runner for management-service.

Usage:
  python -m management_service.db.migrate up
  python -m management_service.db.migrate down [--steps N]
  python -m management_service.db.migrate status
  python -m management_service.db.migrate --baseline
"""

from __future__ import annotations

import argparse
import hashlib
import sys
from pathlib import Path
from typing import Any

import psycopg

from management_service.core.config import settings
from management_service.core.logging import configure_logging, get_logger

logger = get_logger(__name__)

MIGRATIONS_DIR = Path(__file__).with_name("migrations")
SCHEMA_MIGRATIONS_TABLE = "schema_migrations"
ADVISORY_LOCK_ID = 123456789


def _checksum(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def _ensure_schema_migrations_table(conn: psycopg.Connection[Any]) -> None:
    with conn.cursor() as cur:
        cur.execute(
            f"""
            CREATE TABLE IF NOT EXISTS {SCHEMA_MIGRATIONS_TABLE} (
                version TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                checksum TEXT NOT NULL,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
    conn.commit()


def _discover_migrations() -> list[dict[str, Any]]:
    migrations: list[dict[str, Any]] = []
    if not MIGRATIONS_DIR.exists():
        return migrations
    for up_path in sorted(MIGRATIONS_DIR.glob("*.up.sql")):
        version = up_path.name.split("_", 1)[0]
        name = up_path.name[len(version) + 1 : -len(".up.sql")]
        down_path = MIGRATIONS_DIR / up_path.name.replace(".up.sql", ".down.sql")
        migrations.append(
            {
                "version": version,
                "name": name,
                "up_path": up_path,
                "down_path": down_path if down_path.exists() else None,
            }
        )
    return migrations


def _get_applied(conn: psycopg.Connection[Any]) -> dict[str, dict[str, Any]]:
    with conn.cursor() as cur:
        cur.execute(
            f"SELECT version, name, checksum FROM {SCHEMA_MIGRATIONS_TABLE} ORDER BY version"
        )
        rows = cur.fetchall()
    applied: dict[str, dict[str, Any]] = {}
    for row in rows:
        if isinstance(row, dict):
            applied[row["version"]] = row
        else:
            applied[row[0]] = {"version": row[0], "name": row[1], "checksum": row[2]}
    return applied


def cmd_up(conn: psycopg.Connection[Any], baseline: bool = False) -> int:
    _ensure_schema_migrations_table(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_lock(%s)", (ADVISORY_LOCK_ID,))
    try:
        migrations = _discover_migrations()
        applied = _get_applied(conn)
        if baseline and not applied and migrations:
            m = migrations[0]
            up_sql = m["up_path"].read_text(encoding="utf-8")
            with conn.cursor() as cur:
                cur.execute(
                    f"INSERT INTO {SCHEMA_MIGRATIONS_TABLE} (version, name, checksum) VALUES (%s, %s, %s)",
                    (m["version"], m["name"], _checksum(up_sql)),
                )
            conn.commit()
            logger.info("baseline_applied", version=m["version"], name=m["name"])
            return 0
        for m in migrations:
            if m["version"] in applied:
                up_sql = m["up_path"].read_text(encoding="utf-8")
                expected = _checksum(up_sql)
                got = applied[m["version"]].get("checksum")
                if got and got != expected:
                    raise RuntimeError(
                        f"Checksum mismatch for migration {m['version']}_{m['name']}"
                    )
                continue
            up_sql = m["up_path"].read_text(encoding="utf-8")
            if not up_sql.strip():
                continue
            try:
                with conn.transaction(), conn.cursor() as cur:
                    cur.execute(up_sql)
                    cur.execute(
                        f"INSERT INTO {SCHEMA_MIGRATIONS_TABLE} (version, name, checksum) VALUES (%s, %s, %s)",
                        (m["version"], m["name"], _checksum(up_sql)),
                    )
                logger.info("migration_applied", version=m["version"], name=m["name"])
            except Exception:
                logger.error("migration_failed", version=m["version"], name=m["name"])
                raise
        return 0
    finally:
        with conn.cursor() as cur:
            cur.execute("SELECT pg_advisory_unlock(%s)", (ADVISORY_LOCK_ID,))
        conn.commit()


def cmd_down(conn: psycopg.Connection[Any], steps: int = 1) -> int:
    _ensure_schema_migrations_table(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_lock(%s)", (ADVISORY_LOCK_ID,))
    try:
        migrations = _discover_migrations()
        applied = _get_applied(conn)
        to_rollback = []
        for m in reversed(migrations):
            if m["version"] in applied:
                to_rollback.append(m)
                if len(to_rollback) >= steps:
                    break
        if not to_rollback:
            logger.info("no_migrations_to_rollback")
            return 0
        for m in to_rollback:
            if not m["down_path"] or not m["down_path"].exists():
                raise RuntimeError(f"No down migration found for {m['version']}_{m['name']}")
            down_sql = m["down_path"].read_text(encoding="utf-8")
            if not down_sql.strip():
                continue
            try:
                with conn.transaction(), conn.cursor() as cur:
                    cur.execute(down_sql)
                    cur.execute(
                        f"DELETE FROM {SCHEMA_MIGRATIONS_TABLE} WHERE version = %s",
                        (m["version"],),
                    )
                logger.info("migration_rolled_back", version=m["version"], name=m["name"])
            except Exception:
                logger.error("migration_rollback_failed", version=m["version"], name=m["name"])
                raise
        return 0
    finally:
        with conn.cursor() as cur:
            cur.execute("SELECT pg_advisory_unlock(%s)", (ADVISORY_LOCK_ID,))
        conn.commit()


def cmd_status(conn: psycopg.Connection[Any]) -> int:
    _ensure_schema_migrations_table(conn)
    migrations = _discover_migrations()
    applied = _get_applied(conn)
    print("Migration status:")
    for m in migrations:
        version = m["version"]
        name = m["name"]
        if version in applied:
            up_sql = m["up_path"].read_text(encoding="utf-8")
            expected = _checksum(up_sql)
            got = applied[version].get("checksum")
            status = "APPLIED" if got == expected else "CHECKSUM_MISMATCH"
            print(f"  {version}_{name}: {status}")
        else:
            print(f"  {version}_{name}: PENDING")
    if not migrations:
        print("  (no migrations found)")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Management service migrations")
    parser.add_argument("command", nargs="?", default="up", choices=["up", "down", "status"])
    parser.add_argument("--steps", type=int, default=1)
    parser.add_argument("--baseline", action="store_true")
    args = parser.parse_args(argv)
    configure_logging()
    with psycopg.connect(settings.database_url) as conn:
        if args.command == "up":
            return cmd_up(conn, baseline=args.baseline)
        elif args.command == "down":
            return cmd_down(conn, steps=args.steps)
        elif args.command == "status":
            return cmd_status(conn)
    return 0


if __name__ == "__main__":
    sys.exit(main())
