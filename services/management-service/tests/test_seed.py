from unittest.mock import MagicMock, patch

import management_service.db.seed as seed_module


class TestSeed:
    def test_fixture_file_exists(self) -> None:
        assert seed_module.MOCK_DATA_FILE.is_file()

    def test_seed_executes_fixture_inside_transaction(self) -> None:
        conn = MagicMock()
        sql = seed_module.MOCK_DATA_FILE.read_text(encoding="utf-8")

        seed_module.seed(conn)

        conn.transaction.assert_called_once()
        cursor = conn.cursor.return_value.__enter__.return_value
        cursor.execute.assert_called_once_with(sql)

    def test_main_refuses_outside_development(self, monkeypatch) -> None:
        monkeypatch.setattr(seed_module.settings, "app_env", "production")

        with patch.object(seed_module.psycopg, "connect") as connect:
            assert seed_module.main([]) == 1

        connect.assert_not_called()

    def test_main_force_allows_any_environment(self, monkeypatch) -> None:
        monkeypatch.setattr(seed_module.settings, "app_env", "production")
        conn = MagicMock()
        conn.__enter__.return_value = conn

        with (
            patch.object(seed_module.psycopg, "connect", return_value=conn) as connect,
            patch.object(seed_module, "seed") as seed,
        ):
            assert seed_module.main(["--force"]) == 0

        connect.assert_called_once()
        seed.assert_called_once_with(conn)
