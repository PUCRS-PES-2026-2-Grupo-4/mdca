from __future__ import annotations

from typing import Any

import pytest

from management_service.db import migrate


class FakeCursor:
    def __init__(self, conn: FakeConnection) -> None:
        self.conn = conn
        self.last_sql = ""
        self.last_params: Any = None

    def execute(self, sql: str, params: Any = None) -> None:
        self.last_sql = sql
        self.last_params = params
        self.conn.executed.append((sql, params))
        if sql.strip().upper().startswith("INSERT INTO SCHEMA_MIGRATIONS"):
            assert params is not None
            self.conn.inserted.append(params)

    def fetchall(self) -> list[tuple[str, str, str]]:
        if "FROM schema_migrations" in self.last_sql:
            return list(self.conn.applied_rows)
        return []

    def __enter__(self) -> FakeCursor:
        return self

    def __exit__(self, *args: object) -> None:
        return None


class FakeTransaction:
    def __init__(self, conn: FakeConnection) -> None:
        self.conn = conn

    def __enter__(self) -> FakeTransaction:
        return self

    def __exit__(self, exc_type: Any, *args: object) -> None:
        if exc_type is None:
            self.conn.commits += 1
        else:
            self.conn.rollbacks += 1


class FakeConnection:
    def __init__(self, applied_rows: list[tuple[str, str, str]] | None = None) -> None:
        self.applied_rows = applied_rows or []
        self.executed: list[tuple[str, Any]] = []
        self.inserted: list[Any] = []
        self.deleted: list[Any] = []
        self.commits = 0
        self.rollbacks = 0

    def cursor(self) -> FakeCursor:
        return FakeCursor(self)

    def transaction(self) -> FakeTransaction:
        return FakeTransaction(self)

    def commit(self) -> None:
        self.commits += 1

    def rollback(self) -> None:
        self.rollbacks += 1


def _checksum_for(version: str) -> str:
    migration = next(m for m in migrate._discover_migrations() if m["version"] == version)
    return migrate._checksum(migration["up_path"].read_text(encoding="utf-8"))


def test_discover_migrations_sorted_and_paired() -> None:
    migrations = migrate._discover_migrations()

    assert migrations, "expected at least the initial migration"
    versions = [m["version"] for m in migrations]
    assert versions == sorted(versions)
    assert migrations[0]["name"] == "initial_schema"
    assert migrations[0]["down_path"] is not None


def test_up_applies_pending_migration() -> None:
    conn = FakeConnection()

    assert migrate.cmd_up(conn) == 0

    assert conn.inserted, "expected the migration to be recorded"
    sqls = [sql for sql, _ in conn.executed]
    assert any("CREATE TABLE IF NOT EXISTS pessoa" in sql for sql in sqls)
    assert "SELECT pg_advisory_unlock(%s)" in sqls


def test_up_is_noop_when_already_applied() -> None:
    migrations = migrate._discover_migrations()
    conn = FakeConnection(
        applied_rows=[
            (m["version"], m["name"], _checksum_for(m["version"])) for m in migrations
        ]
    )

    assert migrate.cmd_up(conn) == 0

    assert conn.inserted == []
    sqls = [sql for sql, _ in conn.executed]
    assert not any("CREATE TABLE IF NOT EXISTS pessoa" in sql for sql in sqls)


def test_up_rejects_checksum_mismatch() -> None:
    version = migrate._discover_migrations()[0]["version"]
    conn = FakeConnection(applied_rows=[(version, "initial_schema", "deadbeef")])

    with pytest.raises(RuntimeError, match="Checksum mismatch"):
        migrate.cmd_up(conn)


def test_baseline_records_without_executing_schema() -> None:
    conn = FakeConnection()

    assert migrate.cmd_up(conn, baseline=True) == 0

    assert len(conn.inserted) == 1
    sqls = [sql for sql, _ in conn.executed]
    assert not any("CREATE TABLE IF NOT EXISTS pessoa" in sql for sql in sqls)


def test_down_rolls_back_last_migration() -> None:
    version = migrate._discover_migrations()[0]["version"]
    conn = FakeConnection(applied_rows=[(version, "initial_schema", _checksum_for(version))])

    assert migrate.cmd_down(conn, steps=1) == 0

    sqls = [sql for sql, _ in conn.executed]
    assert any("DROP TABLE IF EXISTS pessoa" in sql for sql in sqls)
    assert any("DELETE FROM schema_migrations" in sql for sql in sqls)


def test_status_reports_applied_and_pending(capsys: pytest.CaptureFixture[str]) -> None:
    version = migrate._discover_migrations()[0]["version"]
    conn = FakeConnection(applied_rows=[(version, "initial_schema", _checksum_for(version))])

    assert migrate.cmd_status(conn) == 0

    output = capsys.readouterr().out
    assert f"{version}_initial_schema: APPLIED" in output
