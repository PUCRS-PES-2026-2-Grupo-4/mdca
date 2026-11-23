from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from management_service.core import audit
from management_service.db import connection

MIGRATION = "20261119000000_audit_log.up.sql"
SERVICES = Path(__file__).resolve().parents[2]


def _shared_block(path: Path) -> str:
    return path.read_text(encoding="utf-8").split("-- Triggers")[0]


def test_bloco_compartilhado_igual_ao_do_financeiro() -> None:
    gestao = SERVICES / "management-service/src/management_service/db/migrations" / MIGRATION
    financeiro = SERVICES / "financial-service/migrations/202611190001_audit_log.tx.up.sql"
    if not financeiro.exists():
        pytest.skip("financial-service fora deste checkout")
    assert _shared_block(gestao) == _shared_block(financeiro)


def test_apply_sem_contexto_manda_tudo_vazio() -> None:
    audit.set_context(audit.AuditContext())
    cur = MagicMock()
    audit.apply(cur)
    sql, params = cur.execute.call_args.args
    assert "set_config('app.actor_id', %s, true)" in sql
    assert params == ("", "", "", "", "", "")


def test_apply_com_ator() -> None:
    audit.set_context(audit.AuditContext(actor=audit.Actor(7, "gestao", "gestao@mdca.org"), action="editado"))
    cur = MagicMock()
    audit.apply(cur)
    assert cur.execute.call_args.args[1] == ("7", "gestao", "gestao@mdca.org", "editado", "", "")
    audit.set_context(audit.AuditContext())


def test_get_cursor_de_escrita_aplica_o_contexto_e_o_de_leitura_nao() -> None:
    conn = MagicMock()
    cur = conn.cursor.return_value.__enter__.return_value
    with patch.object(connection, "get_connection") as get_connection:
        get_connection.return_value.__enter__.return_value = conn
        with connection.get_cursor(commit=False):
            pass
        assert cur.execute.call_count == 0
        with connection.get_cursor():
            pass
        assert "app.actor_id" in cur.execute.call_args.args[0]


def test_escrita_registra_o_ator_do_token(client: TestClient) -> None:
    vistos: list[Any] = []

    def deletar(cnpj: str) -> None:
        vistos.append(audit.current())

    with (
        patch.object(audit, "_verify", return_value=audit.Actor(3, "admin", "admin@mdca.org")) as verify,
        patch("management_service.api.projetos.FinanciadorService.deletar_financiador", side_effect=deletar),
    ):
        resposta = client.delete("/financiadores/12345678000190", headers={"Authorization": "Bearer abc"})
        assert resposta.status_code == 204
        verify.assert_called_once_with("Bearer abc")
        assert vistos[0].actor == audit.Actor(3, "admin", "admin@mdca.org")

        vistos.clear()
        verify.reset_mock()
        client.delete("/financiadores/12345678000190")
        verify.assert_not_called()
        assert vistos[0].actor is None
