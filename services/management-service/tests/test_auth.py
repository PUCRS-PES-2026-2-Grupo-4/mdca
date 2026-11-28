import asyncio
from collections.abc import Callable, Generator
from contextlib import asynccontextmanager
from threading import Barrier
from typing import Any
from unittest.mock import MagicMock, patch

import httpx
import pytest
from fastapi import Request
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

from management_service.api.autenticacao import AuthService, User, auth_service
from management_service.core import audit
from management_service.main import app

DELETE_PATH = "/financiadores/12345678000190?reason=teste"
DELETE_SERVICE = "management_service.api.projetos.FinanciadorService.deletar_financiador"
USER = {"id": 7, "username": "gestao", "email": "gestao@mdca.org", "roles": ["management"], "status": "active"}
AuthBackend = Callable[[Callable[[httpx.Request], httpx.Response]], None]


@pytest.fixture
def auth_backend(monkeypatch: pytest.MonkeyPatch) -> Generator[tuple[TestClient, AuthBackend], None, None]:
    """Run the real validate_token against a fake auth-service; unhandled errors become 500."""
    with TestClient(app, raise_server_exceptions=False) as client:
        def respond_with(handler: Callable[[httpx.Request], httpx.Response]) -> None:
            fake = httpx.AsyncClient(base_url=auth_service.base_url, transport=httpx.MockTransport(handler))
            monkeypatch.setattr(auth_service, "client", fake)

        yield client, respond_with
        monkeypatch.undo()  # The lifespan closes the real client, not the fake one.


@pytest.mark.parametrize("authorization", [None, "", "Basic abc", "Bearer", "Bearer "])
def test_token_ausente_ou_malformado_nao_executa_escrita(
    unauthenticated_client: TestClient, authorization: str | None,
) -> None:
    headers = {"Authorization": authorization} if authorization is not None else {}
    with patch.object(auth_service, "validate_token") as validate, patch(DELETE_SERVICE) as delete:
        result = unauthenticated_client.delete(DELETE_PATH, headers=headers)
    assert result.status_code == 403
    assert isinstance(result.json()["error"], str)
    validate.assert_not_called()
    delete.assert_not_called()


@pytest.mark.parametrize("roles", [["management"], ["admin"], ["finance", "management"]])
def test_escrita_identifica_usuario_verificado_e_aplica_na_transacao(
    unauthenticated_client: TestClient, roles: list[str],
) -> None:
    cursor = MagicMock()
    with (
        patch.object(auth_service, "validate_token", return_value={**USER, "roles": roles}) as validate,
        patch(DELETE_SERVICE, side_effect=lambda _: audit.apply(cursor)) as delete,
    ):
        result = unauthenticated_client.delete(
            DELETE_PATH,
            headers={"Authorization": "Bearer token", "X-User-Id": "999", "X-User-Name": "forjado"},
        )
    assert result.status_code == 204
    delete.assert_called_once_with("12345678000190")
    validate.assert_awaited_once_with("token")
    assert cursor.execute.call_args.args[1] == (
        "7", "gestao", "gestao@mdca.org", "excluido", "teste", "12345678000190", "financiador", "",
    )


@pytest.mark.asyncio
async def test_validacao_consulta_me_do_auth_service_com_o_token() -> None:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(200, json=USER)

    service = AuthService(base_url="http://auth/api/v1")
    service.client = httpx.AsyncClient(base_url=service.base_url, transport=httpx.MockTransport(handler))
    assert await service.validate_token("token") == USER
    assert [(request.method, str(request.url)) for request in requests] == [("GET", "http://auth/api/v1/me")]
    assert requests[0].headers["Authorization"] == "Bearer token"


@pytest.mark.xfail(reason="#272", strict=True)
@pytest.mark.parametrize(
    "user",
    [
        {**USER, "roles": ["finance"]},
        {**USER, "roles": []},
        {**USER, "status": "inactive"},
        {**USER, "status": "banned", "roles": ["admin"]},
    ],
)
def test_usuario_sem_permissao_nao_executa_escrita(
    unauthenticated_client: TestClient, user: dict[str, Any],
) -> None:
    with patch.object(auth_service, "validate_token", return_value=user), patch(DELETE_SERVICE) as delete:
        result = unauthenticated_client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == 403
    delete.assert_not_called()


@pytest.mark.parametrize("status", [401, 403, 404, 429, 500, 503])
def test_rejeicao_do_auth_nao_executa_escrita(auth_backend: tuple[TestClient, AuthBackend], status: int) -> None:
    client, respond_with = auth_backend
    respond_with(lambda _: httpx.Response(status, text="segredo"))
    with patch(DELETE_SERVICE) as delete:
        result = client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == (401 if status == 401 else 503)
    assert "segredo" not in result.text
    delete.assert_not_called()


def _raise(error: Exception) -> Callable[[httpx.Request], httpx.Response]:
    def handler(_: httpx.Request) -> httpx.Response:
        raise error

    return handler


def _ok(**body: Any) -> Callable[[httpx.Request], httpx.Response]:
    return lambda _: httpx.Response(200, **body)


INVALID_AUTH_RESPONSES = [
    pytest.param(_raise(httpx.ConnectError("segredo")), id="connect"),
    pytest.param(_raise(httpx.ReadTimeout("segredo")), id="timeout"),
    pytest.param(_raise(httpx.RemoteProtocolError("segredo")), id="protocol"),
    pytest.param(_ok(content=b"segredo"), id="not-json"),
    pytest.param(_ok(content=b"\xff"), id="not-utf8"),
    *(
        pytest.param(_ok(json=payload), id=f"payload-{index}")
        for index, payload in enumerate(
            [None, [], {}, {**USER, "id": "7"}, {**USER, "id": 0}, {**USER, "id": True}, {**USER, "roles": "management"}],
        )
    ),
]


@pytest.mark.parametrize("handler", INVALID_AUTH_RESPONSES)
def test_auth_indisponivel_ou_resposta_invalida_nao_executa_escrita(
    auth_backend: tuple[TestClient, AuthBackend], handler: Callable[[httpx.Request], httpx.Response],
) -> None:
    client, respond_with = auth_backend
    respond_with(handler)
    with patch(DELETE_SERVICE) as delete:
        result = client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code >= 500
    assert "segredo" not in result.text
    delete.assert_not_called()


@pytest.mark.xfail(reason="#285", strict=True)
@pytest.mark.parametrize("handler", INVALID_AUTH_RESPONSES)
def test_auth_indisponivel_ou_resposta_invalida_responde_503(
    auth_backend: tuple[TestClient, AuthBackend], handler: Callable[[httpx.Request], httpx.Response],
) -> None:
    client, respond_with = auth_backend
    respond_with(handler)
    with patch(DELETE_SERVICE):
        result = client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == 503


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
    assert result.status_code == 403
    write.assert_not_called()


def test_leitura_exige_token_e_preflight_nao(unauthenticated_client: TestClient) -> None:
    # GET /projetos/ deixou de ser aberto: o financial-service repassa o Bearer do usuário (#264).
    with (
        patch.object(auth_service, "validate_token") as validate,
        patch("management_service.api.projetos.ProjetoService.listar_projetos", return_value=[]) as listar,
    ):
        assert unauthenticated_client.get("/projetos/").status_code == 403
        result = unauthenticated_client.options(
            DELETE_PATH,
            headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "DELETE"},
        )
        assert result.status_code == 200
    validate.assert_not_called()
    listar.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize("fail", [False, True])
async def test_contexto_restaurado_apos_sucesso_ou_falha(fail: bool) -> None:
    before = audit.current()
    request = Request({"type": "http", "method": "DELETE", "headers": [(b"authorization", b"Bearer token")]})
    try:
        async with asynccontextmanager(audit.audit_actor)(request, User.model_validate(USER)):
            assert audit.current().actor == audit.Actor(7, "gestao", "gestao@mdca.org")
            if fail:
                raise RuntimeError("erro de escrita")
    except RuntimeError:
        assert fail
    assert audit.current() == before


@pytest.mark.asyncio
async def test_requisicoes_concorrentes_nao_misturam_autores() -> None:
    barrier = Barrier(2)
    actors: list[str] = []

    def validate(token: str) -> dict[str, Any]:
        return {**USER, "id": int(token)}

    def delete(_: str) -> None:
        barrier.wait(timeout=5)
        cursor = MagicMock()
        audit.apply(cursor)
        actors.append(cursor.execute.call_args.args[1][0])

    with patch.object(auth_service, "validate_token", side_effect=validate), patch(DELETE_SERVICE, side_effect=delete):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            results = await asyncio.gather(
                client.delete(DELETE_PATH, headers={"Authorization": "Bearer 7"}),
                client.delete(DELETE_PATH, headers={"Authorization": "Bearer 8"}),
            )
    assert [result.status_code for result in results] == [204, 204]
    assert sorted(actors) == ["7", "8"]
