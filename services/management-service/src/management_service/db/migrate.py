"""Aplica o schema do management-service (idempotente).

Uso: python -m management_service.db.migrate
"""

from pathlib import Path

import psycopg

from management_service.core.config import settings
from management_service.core.logging import configure_logging, get_logger

SCHEMA_FILE = Path(__file__).with_name("create_tables.sql")

logger = get_logger(__name__)


def migrate() -> None:
    sql = SCHEMA_FILE.read_text(encoding="utf-8")
    with psycopg.connect(settings.database_url) as conn:
        conn.execute(sql)  # type: ignore[arg-type]
    logger.info("schema_aplicado", arquivo=SCHEMA_FILE.name)


if __name__ == "__main__":
    configure_logging()
    migrate()
