from unittest.mock import patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from management_service.api.autenticacao import auth_service
from management_service.core.exceptions import DatabaseError
from management_service.main import app

PATH = "/audit-log/search"
SEARCH = "management_service.api.auditoria.AuditoriaService.buscar"
CURSOR = "management_service.services.auditoria.get_cursor"
ACTIONS = ("criado", "editado", "cancelado", "reativado", "excluido", "restaurado", "pago")
EMPTY = {"entries": [], "count": 0, "totals": dict.fromkeys(ACTIONS, 0)}
NO_TOKEN = [None, "", "Basic abc", "Bearer "]


def user(*, roles: list[str] | None = None, status: str = "active") -> dict:
    return {
        "id": 7, "username": "gestao", "email": "gestao@mdca.org",
        "roles": ["management"] if roles is None else roles, "status": status,
    }


def test_consulta_preserva_contrato_e_identificador_textual(client: TestClient) -> None:
    expected = {
        "entries": [{
            "id": 12,
            "at": "2026-11-22T10:00:00-03:00",
            "user": {"id": 7, "name": "gestao", "email": "gestao@mdca.org"},
            "action": "editado",
            "entity": {
                "domain": "gestao", "type": "pessoa", "label": "Pessoa", "id": "00123456789",
                "description": "Ana Maria", "deleted": False,
            },
            "reason": None,
            "changes": [{"field": "nome", "label": "Nome", "from": "Ana", "to": "Ana Maria"}],
        }],
        "count": 1,
        "totals": {**EMPTY["totals"], "editado": 1},
    }
    with patch(SEARCH, return_value=expected) as search:
        result = client.get(PATH)
    assert result.status_code == 200
    assert result.json() == expected
    search.assert_called_once_with(action="", from_date="", to_date="", search="", entity_type="", entity_id="")


def test_filtros_sao_repassados_sem_parametro_de_dominio(client: TestClient) -> None:
    with patch(SEARCH, return_value=EMPTY) as search:
        result = client.get(PATH, params={
            "domain": "gestao", "action": "criado,editado", "from": "2026-11-01",
            "to": "2026-11-22", "search": "João", "entityType": "pessoa", "entityId": "00123456789",
        })
    assert result.status_code == 200
    assert result.json() == EMPTY
    search.assert_called_once_with(
        action="criado,editado", from_date="2026-11-01", to_date="2026-11-22", search="João",
        entity_type="pessoa", entity_id="00123456789",
    )


@pytest.mark.parametrize("roles", [["management"], ["admin"], ["finance", "management"]])
def test_get_da_auditoria_exige_usuario_verificado(
    unauthenticated_client: TestClient, roles: list[str],
) -> None:
    with (
        patch.object(auth_service, "validate_token", return_value=user(roles=roles)) as validate,
        patch(SEARCH, return_value=EMPTY) as search,
    ):
        result = unauthenticated_client.get(PATH, headers={"Authorization": "Bearer valid"})
    assert result.status_code == 200
    validate.assert_awaited_once_with("valid")
    search.assert_called_once()


@pytest.mark.parametrize("authorization", NO_TOKEN)
def test_auditoria_sem_token_valido_nao_chega_ao_servico(
    unauthenticated_client: TestClient, authorization: str | None,
) -> None:
    headers = {"Authorization": authorization} if authorization is not None else {}
    with (
        patch.object(auth_service, "validate_token", return_value=user()) as validate,
        patch(SEARCH) as search,
        patch(CURSOR) as cursor,
    ):
        result = unauthenticated_client.get(PATH, headers=headers)
    assert isinstance(result.json()["error"], str)
    validate.assert_not_called()
    search.assert_not_called()
    cursor.assert_not_called()


@pytest.mark.parametrize("authorization", NO_TOKEN)
@pytest.mark.parametrize("query", ["", "?domain=financeiro"])
def test_auditoria_sem_token_valido_responde_401(
    unauthenticated_client: TestClient, authorization: str | None, query: str,
) -> None:
    headers = {"Authorization": authorization} if authorization is not None else {}
    with patch(SEARCH), patch(CURSOR):
        result = unauthenticated_client.get(f"{PATH}{query}", headers=headers)
    assert (result.status_code, result.json()) == (401, {"error": "Token de acesso ausente ou inválido."})
    assert result.headers["WWW-Authenticate"] == "Bearer"


@pytest.mark.parametrize(
    ("roles", "status", "message"),
    [
        (["finance"], "active", "Usuário sem permissão para esta operação."),
        ([], "active", "Usuário sem permissão para esta operação."),
        (["management"], "inactive", "Usuário inativo ou bloqueado."),
        (["admin"], "banned", "Usuário inativo ou bloqueado."),
    ],
)
def test_usuario_sem_acesso_nao_le_auditoria(
    unauthenticated_client: TestClient, roles: list[str], status: str, message: str,
) -> None:
    with (
        patch.object(auth_service, "validate_token", return_value=user(roles=roles, status=status)),
        patch(SEARCH, return_value=EMPTY) as search,
        patch(CURSOR) as cursor,
    ):
        result = unauthenticated_client.get(PATH, headers={"Authorization": "Bearer valid"})
    assert result.status_code == 403
    assert result.json() == {"error": message}
    search.assert_not_called()
    cursor.assert_not_called()


@pytest.mark.parametrize(("status", "message"), [
    (401, "Token recusado pelo serviço de autenticação."),
    (503, "Falha na comunicação com o serviço de autenticação."),
])
def test_falha_de_autenticacao_nao_le_auditoria(
    unauthenticated_client: TestClient, status: int, message: str,
) -> None:
    with (
        patch.object(auth_service, "validate_token", side_effect=HTTPException(status_code=status, detail=message)),
        patch(SEARCH) as search,
        patch(CURSOR) as cursor,
    ):
        result = unauthenticated_client.get(PATH, headers={"Authorization": "Bearer invalid"})
    assert result.status_code == status
    assert result.json() == {"error": message}
    search.assert_not_called()
    cursor.assert_not_called()


@pytest.mark.parametrize("query", [
    "domain=financeiro", "domain=rh", "domain=", "domain=Gestao", "domain=gestao%20",
    "domain=gestao&domain=financeiro", "domain=financeiro&domain=gestao",
])
def test_dominio_diferente_de_gestao_e_recusado_antes_da_leitura(client: TestClient, query: str) -> None:
    with patch(SEARCH) as search, patch(CURSOR) as cursor:
        result = client.get(f"{PATH}?{query}")
    assert result.status_code == 400
    assert "domain" in result.json()["error"]
    search.assert_not_called()
    cursor.assert_not_called()


def test_parametro_invalido_nao_contorna_autenticacao(unauthenticated_client: TestClient) -> None:
    with patch(SEARCH) as search:
        result = unauthenticated_client.get(f"{PATH}?domain=financeiro")
    assert "domain" not in result.json()["error"]  # Auth answers before the domain check.
    search.assert_not_called()


@pytest.mark.parametrize("params", [
    {"action": "apagado"}, {"from": "22/11/2026"}, {"to": "2026-02-30"},
    {"entityType": "transaction"}, {"entityType": "financeiro"}, {"entityType": "Pessoa"},
])
def test_filtro_invalido_retorna_400_sem_consultar_banco(client: TestClient, params: dict[str, str]) -> None:
    with patch(CURSOR) as cursor:
        result = client.get(PATH, params=params)
    assert result.status_code == 400
    assert isinstance(result.json()["error"], str)
    cursor.assert_not_called()


@pytest.mark.parametrize("error", [
    DatabaseError("consulta falhou", Exception("senha: segredo")),
    RuntimeError('relation "audit_log" does not exist; segredo'),
])
def test_falha_de_leitura_nao_expoe_detalhes_internos(error: Exception) -> None:
    with (
        patch.object(auth_service, "validate_token", return_value=user()),
        patch(SEARCH, side_effect=error),
        TestClient(app, raise_server_exceptions=False) as client,
    ):
        result = client.get(PATH, headers={"Authorization": "Bearer valid"})
    assert result.status_code == 500
    assert result.json() == {"error": "Erro interno do servidor."}


def test_preflight_da_consulta_nao_exige_token(unauthenticated_client: TestClient) -> None:
    with patch.object(auth_service, "validate_token") as validate, patch(SEARCH) as search:
        result = unauthenticated_client.options(PATH, headers={
            "Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "Authorization",
        })
    assert result.status_code == 200
    validate.assert_not_called()
    search.assert_not_called()


def test_identificador_de_vinculo_e_repassado_como_texto_exato(client: TestClient) -> None:
    identifier = "00123456789:9' OR true --"
    with patch(SEARCH, return_value=EMPTY) as search:
        result = client.get(PATH, params={"entityType": "participacao_pessoa_atividade", "entityId": identifier})
    assert result.status_code == 200
    search.assert_called_once_with(
        action="", from_date="", to_date="", search="",
        entity_type="participacao_pessoa_atividade", entity_id=identifier,
    )
