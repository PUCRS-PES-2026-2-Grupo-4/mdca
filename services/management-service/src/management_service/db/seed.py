"""Seed management-service with example data.

Usage:
  python -m management_service.db.seed
  python -m management_service.db.seed --force
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Any

import psycopg

from management_service.core.config import settings
from management_service.core.logging import configure_logging, get_logger

logger = get_logger(__name__)

FIXTURES_DIR = Path(__file__).with_name("fixtures")
MOCK_DATA_FILE = FIXTURES_DIR / "mock_data.sql"
ALLOWED_ENVIRONMENTS = {"development", "dev", "local", "test"}


def seed(conn: psycopg.Connection[Any]) -> None:
    sql = MOCK_DATA_FILE.read_text(encoding="utf-8")
    with conn.transaction(), conn.cursor() as cur:
        cur.execute(sql)
    logger.info("seed_applied", fixture=MOCK_DATA_FILE.name)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Populate management-service with example data")
    parser.add_argument(
        "--force",
        action="store_true",
        help="Allow seeding outside development/test environments",
    )
    args = parser.parse_args(argv)
    configure_logging()

    if settings.app_env.lower() not in ALLOWED_ENVIRONMENTS and not args.force:
        logger.error(
            "seed_refused",
            app_env=settings.app_env,
            hint="set APP_ENV=development or pass --force",
        )
        return 1

    with psycopg.connect(settings.database_url) as conn:
        seed(conn)
    return 0


if __name__ == "__main__":
    sys.exit(main())
