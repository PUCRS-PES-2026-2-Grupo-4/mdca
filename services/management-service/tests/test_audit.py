from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from management_service.api.autenticacao import auth_service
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
    assert params == ("", "", "", "", "", "", "", "")


def test_apply_com_ator() -> None:
    audit.set_context(audit.AuditContext(actor=audit.Actor(7, "gestao", "gestao@mdca.org"), action="editado"))
    cur = MagicMock()
    audit.apply(cur)
    assert cur.execute.call_args.args[1] == ("7", "gestao", "gestao@mdca.org", "editado", "", "", "", "")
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


def test_escrita_registra_o_ator_do_token(unauthenticated_client: TestClient) -> None:
    vistos: list[Any] = []

    def deletar(cnpj: str) -> None:
        vistos.append(audit.current())

    with (
        patch.object(
            auth_service, "validate_token",
            return_value={"id": 3, "username": "admin", "email": "admin@mdca.org", "roles": ["admin"], "status": "active"},
        ) as validate,
        patch("management_service.api.projetos.FinanciadorService.deletar_financiador", side_effect=deletar),
    ):
        resposta = unauthenticated_client.delete("/financiadores/12345678000190?reason=teste", headers={"Authorization": "Bearer abc"})
        assert resposta.status_code == 204
        validate.assert_awaited_once_with("abc")
        assert vistos[0].actor == audit.Actor(3, "admin", "admin@mdca.org")

        vistos.clear()
        validate.reset_mock()
        resposta = unauthenticated_client.delete("/financiadores/12345678000190")
        assert resposta.status_code == 403
        validate.assert_not_called()
        assert vistos == []


def test_descricao_de_atividade_nao_usa_campo_extra_ignorado(client: TestClient, atividade_row: dict) -> None:
    contexts = []
    with (
        patch("management_service.api.atividades.AtividadeService.atualizar_atividade",
              side_effect=lambda *_: contexts.append(audit.current())),
        patch("management_service.api.atividades.AtividadeService.buscar_atividade_por_id", return_value=atividade_row),
    ):
        result = client.put("/atividades/301", json={
            "titulo": "Oficina real", "dataHora": "2026-11-22T14:00:00Z", "nome": "Nome forjado",
        })
    assert result.status_code == 200
    assert contexts[0].entity_type == "atividade"
    assert contexts[0].entity_id == "301"
    assert contexts[0].description == ""  # The trigger uses the actual persisted titulo.


def test_descricao_do_papel_usa_nome_novo_validado(
    client: TestClient, funcionario_payload: dict, funcionario_row: dict,
) -> None:
    contexts = []
    payload = {**funcionario_payload, "nome": "Nome atualizado"}
    with (
        patch("management_service.api.funcionarios.FuncionarioService.atualizar_funcionario",
              side_effect=lambda *_: contexts.append(audit.current())),
        patch("management_service.api.funcionarios.FuncionarioService.buscar_funcionario_por_cpf", return_value=funcionario_row),
    ):
        result = client.put("/funcionarios/123.456.789-00", json=payload)
    assert result.status_code == 200
    assert contexts[0].entity_type == "funcionario"
    assert contexts[0].entity_id == "12345678900"
    assert contexts[0].description == "Nome atualizado"
