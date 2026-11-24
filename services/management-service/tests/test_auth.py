import asyncio
import json
import urllib.error
from contextlib import asynccontextmanager
from http.client import IncompleteRead
from threading import Barrier
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException, Request
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

from management_service.core import audit, auth
from management_service.main import app

DELETE_PATH = "/financiadores/12345678000190?reason=teste"
DELETE_SERVICE = "management_service.api.projetos.FinanciadorService.deletar_financiador"
USER = {"id": 7, "username": "gestao", "email": "gestao@mdca.org", "roles": ["management"], "status": "active"}


def response(payload: Any = USER, *, raw: bytes | None = None, status: int = 200) -> MagicMock:
    result = MagicMock()
    result.__enter__.return_value = result
    result.status = status
    result.read.return_value = raw if raw is not None else json.dumps(payload).encode()
    return result


@pytest.mark.parametrize("authorization", [None, "", "Basic abc", "Bearer", "Bearer ", "Bearer    ", "bearer abc"])
def test_token_ausente_ou_malformado_nao_executa_escrita(
    unauthenticated_client: TestClient, authorization: str | None,
) -> None:
    headers = {"Authorization": authorization} if authorization is not None else {}
    with patch.object(auth.urllib.request, "urlopen") as urlopen, patch(DELETE_SERVICE) as delete:
        result = unauthenticated_client.delete(DELETE_PATH, headers=headers)
    assert result.status_code == 401
    assert result.json() == {"error": auth.UNAUTHENTICATED}
    urlopen.assert_not_called()
    delete.assert_not_called()


@pytest.mark.parametrize("roles", [["management"], ["admin"], ["finance", "management"]])
def test_escrita_identifica_usuario_verificado_e_aplica_na_transacao(
    unauthenticated_client: TestClient, roles: list[str],
) -> None:
    cursor = MagicMock()
    with (
        patch.object(auth.urllib.request, "urlopen", return_value=response({**USER, "roles": roles})) as urlopen,
        patch(DELETE_SERVICE, side_effect=lambda _: audit.apply(cursor)) as delete,
    ):
        result = unauthenticated_client.delete(
            DELETE_PATH,
            headers={"Authorization": "Bearer token", "X-User-Id": "999", "X-User-Name": "forjado"},
        )
    assert result.status_code == 204
    delete.assert_called_once_with("12345678000190")
    request = urlopen.call_args.args[0]
    assert request.full_url == f"{auth.settings.auth_api_url.rstrip('/')}/api/v1/me"
    assert request.get_method() == "GET"
    assert request.get_header("Authorization") == "Bearer token"
    assert request.get_header("Accept") == "application/json"
    assert urlopen.call_args.kwargs == {"timeout": auth.settings.auth_timeout_seconds}
    assert cursor.execute.call_args.args[1] == (
        "7", "gestao", "gestao@mdca.org", "excluido", "teste", "12345678000190", "financiador", "",
    )


@pytest.mark.parametrize(
    ("user", "message"),
    [
        ({**USER, "roles": ["finance"]}, "acesso negado"),
        ({**USER, "roles": []}, "acesso negado"),
        ({**USER, "status": "inactive"}, "usuário inativo ou bloqueado"),
        ({**USER, "status": "banned", "roles": ["admin"]}, "usuário inativo ou bloqueado"),
    ],
)
def test_usuario_sem_permissao_nao_executa_escrita(
    unauthenticated_client: TestClient, user: dict[str, Any], message: str,
) -> None:
    with patch.object(auth.urllib.request, "urlopen", return_value=response(user)), patch(DELETE_SERVICE) as delete:
        result = unauthenticated_client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == 403
    assert result.json() == {"error": message}
    delete.assert_not_called()


@pytest.mark.parametrize("status", [401, 403, 404, 429, 500, 503])
def test_rejeicao_do_auth_nao_executa_escrita(unauthenticated_client: TestClient, status: int) -> None:
    error = urllib.error.HTTPError("http://auth/api/v1/me", status, "segredo", {}, None)
    with patch.object(auth.urllib.request, "urlopen", side_effect=error), patch(DELETE_SERVICE) as delete:
        result = unauthenticated_client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == (401 if status == 401 else 503)
    assert result.json() == {"error": auth.UNAUTHENTICATED if status == 401 else auth.UNAVAILABLE}
    delete.assert_not_called()


@pytest.mark.parametrize(
    "error",
    [urllib.error.URLError("segredo"), TimeoutError("segredo"), ConnectionResetError("segredo"), IncompleteRead(b"segredo")],
)
def test_auth_indisponivel_nao_executa_escrita(unauthenticated_client: TestClient, error: Exception) -> None:
    with patch.object(auth.urllib.request, "urlopen", side_effect=error), patch(DELETE_SERVICE) as delete:
        result = unauthenticated_client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == 503
    assert result.json() == {"error": auth.UNAVAILABLE}
    delete.assert_not_called()


@pytest.mark.parametrize(
    "payload",
    [None, [], {}, {**USER, "id": "7"}, {**USER, "id": 0}, {**USER, "id": True}, {**USER, "roles": "management"}],
)
def test_resposta_invalida_do_auth_nao_executa_escrita(unauthenticated_client: TestClient, payload: Any) -> None:
    with patch.object(auth.urllib.request, "urlopen", return_value=response(payload)), patch(DELETE_SERVICE) as delete:
        result = unauthenticated_client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == 503
    assert result.json() == {"error": auth.UNAVAILABLE}
    delete.assert_not_called()


@pytest.mark.parametrize(("status", "raw"), [(200, b"not json"), (200, b"\xff"), (201, b"{}"), (204, b"")])
def test_status_ou_json_inesperado_do_auth_nao_executa_escrita(
    unauthenticated_client: TestClient, status: int, raw: bytes,
) -> None:
    with patch.object(auth.urllib.request, "urlopen", return_value=response(raw=raw, status=status)), patch(DELETE_SERVICE) as delete:
        result = unauthenticated_client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == 503
    assert result.json() == {"error": auth.UNAVAILABLE}
    delete.assert_not_called()


@pytest.mark.parametrize(
    ("method", "path", "payload", "service"),
    [
        ("POST", "/financiadores/", {"cnpj": "12345678000190", "nome": "Teste"}, "projetos.FinanciadorService.criar_financiador"),
        ("PUT", DELETE_PATH, {"nome": "Teste"}, "projetos.FinanciadorService.atualizar_financiador"),
        ("DELETE", DELETE_PATH, None, "projetos.FinanciadorService.deletar_financiador"),
        ("PATCH", "/participacoes-atividade/11122233344/3?presenca=true", None, "atividades.ParticipacaoPessoaAtividadeService.marcar_presenca_atividade"),
    ],
)
def test_todos_os_metodos_de_escrita_exigem_autenticacao(
    unauthenticated_client: TestClient, method: str, path: str, payload: Any, service: str,
) -> None:
    with patch(f"management_service.api.{service}") as write:
        result = unauthenticated_client.request(method, path, json=payload)
    assert result.status_code == 401
    write.assert_not_called()


def test_leitura_de_projetos_health_e_preflight_preservados(unauthenticated_client: TestClient) -> None:
    with (
        patch.object(auth.urllib.request, "urlopen") as urlopen,
        patch("management_service.api.projetos.ProjetoService.listar_projetos", return_value=[]),
    ):
        assert unauthenticated_client.get("/projetos/").status_code == 200
        assert unauthenticated_client.get("/health").status_code == 200
        result = unauthenticated_client.options(
            DELETE_PATH,
            headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "DELETE"},
        )
        assert result.status_code == 200
    urlopen.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize("fail", [False, True])
async def test_contexto_restaurado_apos_sucesso_ou_falha(fail: bool) -> None:
    before = audit.current()
    request = Request({"type": "http", "method": "DELETE", "headers": [(b"authorization", b"Bearer token")]})
    with patch.object(auth, "verify", return_value=auth.User.model_validate(USER)):
        try:
            async with asynccontextmanager(audit.audit_actor)(request):
                assert audit.current().actor == audit.Actor(7, "gestao", "gestao@mdca.org")
                if fail:
                    raise RuntimeError("erro de escrita")
        except RuntimeError:
            assert fail
    assert audit.current() == before


@pytest.mark.asyncio
async def test_contexto_restaurado_apos_falha_de_autenticacao() -> None:
    before = audit.current()
    request = Request({"type": "http", "method": "DELETE", "headers": []})
    with pytest.raises(HTTPException) as error:
        async with asynccontextmanager(audit.audit_actor)(request):
            pytest.fail("escrita sem autenticação")
    assert error.value.status_code == 401
    assert audit.current() == before


@pytest.mark.asyncio
async def test_requisicoes_concorrentes_nao_misturam_autores() -> None:
    barrier = Barrier(2)
    actors: list[str] = []

    def verify(header: str) -> auth.User:
        return auth.User.model_validate({**USER, "id": int(header.removeprefix("Bearer "))})

    def delete(_: str) -> None:
        barrier.wait(timeout=5)
        cursor = MagicMock()
        audit.apply(cursor)
        actors.append(cursor.execute.call_args.args[1][0])

    with patch.object(auth, "verify", side_effect=verify), patch(DELETE_SERVICE, side_effect=delete):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            results = await asyncio.gather(
                client.delete(DELETE_PATH, headers={"Authorization": "Bearer 7"}),
                client.delete(DELETE_PATH, headers={"Authorization": "Bearer 8"}),
            )
    assert [result.status_code for result in results] == [204, 204]
    assert sorted(actors) == ["7", "8"]
