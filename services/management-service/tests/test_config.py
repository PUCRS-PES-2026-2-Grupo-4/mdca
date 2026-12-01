import pytest

from management_service.core.config import Settings


def test_database_url_from_postgres_vars(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    settings = Settings(_env_file=None, postgres_host="db", postgres_db="mdca")
    assert settings.database_url == "postgresql://user:password@db:5432/mdca"


def test_database_url_env_takes_precedence(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgres://u:p@db:5432/mydb?sslmode=disable")
    settings = Settings(_env_file=None)
    assert settings.database_url == "postgres://u:p@db:5432/mydb?sslmode=disable"


def test_auth_api_url_from_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AUTH_API_URL", "https://auth.example.run.app")
    assert Settings(_env_file=None).auth_api_url == "https://auth.example.run.app"


def test_auth_api_url_default_matches_compose(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AUTH_API_URL", raising=False)
    assert Settings(_env_file=None).auth_api_url == "http://auth-service:8082"
