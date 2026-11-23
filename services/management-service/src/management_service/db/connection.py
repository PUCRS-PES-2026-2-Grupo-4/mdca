import json
from collections.abc import Generator
from contextlib import contextmanager
from datetime import date, datetime
from decimal import Decimal
from typing import Any

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from management_service.core import audit
from management_service.core.config import settings

_pool: ConnectionPool[psycopg.Connection[dict[str, Any]]] | None = None


def get_pool() -> ConnectionPool[psycopg.Connection[dict[str, Any]]]:
    global _pool
    if _pool is None:
        _pool = ConnectionPool(
            conninfo=settings.database_url,
            min_size=1,
            max_size=10,
            kwargs={"row_factory": dict_row},
        )
    return _pool


@contextmanager
def get_connection() -> Generator[psycopg.Connection[dict[str, Any]], None, None]:
    pool = get_pool()
    with pool.connection() as conn:
        yield conn


@contextmanager
def get_cursor(commit: bool = True) -> Generator[psycopg.Cursor[dict[str, Any]], None, None]:
    with get_connection() as conn, conn.cursor() as cur:
        try:
            if commit:
                # Quem escreve e por quê, para o trigger de auditoria (mesma transação).
                audit.apply(cur)
            yield cur
            if commit:
                conn.commit()
        except Exception:
            conn.rollback()
            raise


def json_serial(obj: Any) -> Any:
    if isinstance(obj, datetime | date):
        return obj.isoformat()
    if isinstance(obj, Decimal):
        return float(obj)
    raise TypeError(f"Tipo {type(obj)} não é serializável")


def to_json(data: Any) -> str:
    if data is None:
        return "{}"
    return json.dumps(data, default=json_serial, ensure_ascii=False)


def close_pool() -> None:
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None
