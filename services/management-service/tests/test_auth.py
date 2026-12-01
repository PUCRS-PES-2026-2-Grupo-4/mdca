import asyncio
import re
from collections.abc import Awaitable, Callable, Generator
from contextlib import asynccontextmanager
from threading import Barrier
from typing import Any
from unittest.mock import MagicMock, patch

import httpx
import pytest
from fastapi import Request
from fastapi.dependencies.models import Dependant
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

from management_service.api.autenticacao import AuthService, User, auth_service
from management_service.core import audit
from management_service.core.config import settings
from management_service.main import app

DELETE_PATH = "/financiadores/12345678000190?reason=teste"
DELETE_SERVICE = "management_service.api.projetos.FinanciadorService.deletar_financiador"
USER = {"id": 7, "username": "gestao", "email": "gestao@mdca.org", "roles": ["management"], "status": "active"}
AuthBackend = Callable[[Callable[[httpx.Request], httpx.Response]], None]
NO_TOKEN = [None, "", "Basic abc", "Bearer", "Bearer "]
SEM_TOKEN = {"error": "Token de acesso ausente ou inválido."}
INATIVO = {"error": "Usuário inativo ou bloqueado."}
SEM_PERFIL = {"error": "Usuário sem permissão para esta operação."}
# /health fica fora: o PR de #265 o libera do Bearer.
ROTAS = sorted(
    (method, re.sub(r"\{[^}]+\}", "1", route.path) + ("?reason=teste" if method == "DELETE" else ""))
    for route in app.routes
    if isinstance(route, APIRoute) and route.path != "/health"
    for method in route.methods
)
# HTTPBearer accepts these; verificar_usuario refuses them before auth-service.
SPACED_TOKEN = ["Bearer    ", "Bearer abc def"]
# Like auth-service's TrimSpace: spaces at the ends are dropped before forwarding (#290).
PADDED_TOKEN = ["Bearer  abc", "Bearer abc ", "Bearer abc\t", "bearer abc"]


def _sem_banco() -> Any:
    """A route that skips the role check fails here at once instead of waiting for the database."""
    return patch("management_service.db.connection.get_pool", side_effect=AssertionError("rota chegou ao banco"))


@pytest.fixture
def auth_backend(monkeypatch: pytest.MonkeyPatch) -> Generator[tuple[TestClient, AuthBackend], None, None]:
    """Run the real validate_token against a fake auth-service; unhandled errors become 500."""
    with TestClient(app, raise_server_exceptions=False) as client:
        def respond_with(handler: Callable[[httpx.Request], httpx.Response]) -> None:
            fake = httpx.AsyncClient(base_url=auth_service.base_url, transport=httpx.MockTransport(handler))
            monkeypatch.setattr(auth_service, "client", fake)

        yield client, respond_with
        monkeypatch.undo()  # The lifespan closes the real client, not the fake one.


def _delete_with(client: TestClient, authorization: str | None) -> tuple[httpx.Response, Any, Any]:
    """DELETE with an auth-service that accepts any token."""
    headers = {"Authorization": authorization} if authorization is not None else {}
    with patch.object(auth_service, "validate_token", return_value=USER) as validate, patch(DELETE_SERVICE) as delete:
        return client.delete(DELETE_PATH, headers=headers), validate, delete


@pytest.mark.parametrize("authorization", [*NO_TOKEN, *SPACED_TOKEN])
def test_token_ausente_ou_malformado_nao_executa_escrita(
    unauthenticated_client: TestClient, authorization: str | None,
) -> None:
    result, validate, delete = _delete_with(unauthenticated_client, authorization)
    validate.assert_not_called()
    delete.assert_not_called()
    assert isinstance(result.json()["error"], str)


@pytest.mark.parametrize("authorization", [*NO_TOKEN, *SPACED_TOKEN])
def test_token_ausente_ou_malformado_responde_401(
    unauthenticated_client: TestClient, authorization: str | None,
) -> None:
    result, _, _ = _delete_with(unauthenticated_client, authorization)
    assert (result.status_code, result.json()) == (401, SEM_TOKEN)
    assert result.headers["WWW-Authenticate"] == "Bearer"


@pytest.mark.parametrize("authorization", PADDED_TOKEN)
def test_token_com_espaco_nas_pontas_e_repassado_sem_espaco(
    unauthenticated_client: TestClient, authorization: str,
) -> None:
    result, validate, delete = _delete_with(unauthenticated_client, authorization)
    assert result.status_code == 204
    validate.assert_awaited_once_with("abc")
    delete.assert_called_once()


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

    service = AuthService(base_url="http://auth")
    async with httpx.AsyncClient(base_url=service.base_url, transport=httpx.MockTransport(handler)) as client:
        service.client = client
        assert await service.validate_token("token") == USER
    assert [(request.method, str(request.url)) for request in requests] == [("GET", "http://auth/api/v1/me")]
    assert requests[0].headers["Authorization"] == "Bearer token"
    assert auth_service.base_url == settings.auth_api_url


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("seconds", "expected"),
    [(5.0, httpx.Timeout(5.0, connect=1.0)), (0.5, httpx.Timeout(0.5))],
)
async def test_cliente_do_auth_service_usa_auth_timeout_seconds(
    monkeypatch: pytest.MonkeyPatch, seconds: float, expected: httpx.Timeout,
) -> None:
    monkeypatch.setattr(settings, "auth_timeout_seconds", seconds)
    service = AuthService(base_url="http://auth")
    await service.start()
    try:
        assert service.client is not None
        assert service.client.timeout == expected
    finally:
        await service.stop()


@pytest.mark.parametrize(
    ("user", "error"),
    [
        ({**USER, "roles": ["finance"]}, SEM_PERFIL),
        ({**USER, "roles": []}, SEM_PERFIL),
        ({**USER, "status": "inactive"}, INATIVO),
        ({**USER, "status": "banned", "roles": ["admin"]}, INATIVO),
    ],
)
def test_usuario_sem_permissao_nao_executa_escrita(
    unauthenticated_client: TestClient, user: dict[str, Any], error: dict[str, str],
) -> None:
    with patch.object(auth_service, "validate_token", return_value=user), patch(DELETE_SERVICE) as delete:
        result = unauthenticated_client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == 403
    assert result.json() == error
    delete.assert_not_called()


def test_finance_ativo_lista_projetos(unauthenticated_client: TestClient) -> None:
    # The financial-service forwards the user's Bearer to GET /projetos/ (#264); #272 keeps finance here.
    finance = {**USER, "roles": ["finance"]}
    with (
        patch.object(auth_service, "validate_token", return_value=finance),
        patch("management_service.api.projetos.ProjetoService.listar_projetos", return_value=[]) as listar,
    ):
        result = unauthenticated_client.get("/projetos/", headers={"Authorization": "Bearer token"})
    assert result.status_code == 200
    listar.assert_called_once()


def test_finance_ativo_nao_lista_educandos(unauthenticated_client: TestClient) -> None:
    finance = {**USER, "roles": ["finance"]}
    with (
        patch.object(auth_service, "validate_token", return_value=finance),
        patch("management_service.api.educandos.EducandoService.listar_educandos", return_value=[]) as listar,
    ):
        result = unauthenticated_client.get("/educandos/", headers={"Authorization": "Bearer token"})
    assert result.status_code == 403
    listar.assert_not_called()


@pytest.mark.parametrize("roles", [["management"], ["admin"]])
@pytest.mark.parametrize(
    ("path", "service"),
    [
        ("/projetos/", "projetos.ProjetoService.listar_projetos"),
        ("/educandos/", "educandos.EducandoService.listar_educandos"),
    ],
)
def test_gestao_ativa_le_rotas(
    unauthenticated_client: TestClient, roles: list[str], path: str, service: str,
) -> None:
    with (
        patch.object(auth_service, "validate_token", return_value={**USER, "roles": roles}),
        patch(f"management_service.api.{service}", return_value=[]) as listar,
    ):
        result = unauthenticated_client.get(path, headers={"Authorization": "Bearer token"})
    assert result.status_code == 200
    listar.assert_called_once()


@pytest.mark.parametrize(("method", "path"), ROTAS)
def test_usuario_inativo_recebe_403_em_toda_rota(
    unauthenticated_client: TestClient, method: str, path: str,
) -> None:
    inativo = {**USER, "roles": ["admin", "management", "finance"], "status": "inactive"}
    with patch.object(auth_service, "validate_token", return_value=inativo), _sem_banco():
        result = unauthenticated_client.request(method, path, headers={"Authorization": "Bearer token"})
    assert (result.status_code, result.json()) == (403, INATIVO)


@pytest.mark.parametrize(
    ("method", "path"), [rota for rota in ROTAS if rota != ("GET", "/projetos/")],
)
def test_finance_recebe_403_fora_da_listagem_de_projetos(
    unauthenticated_client: TestClient, method: str, path: str,
) -> None:
    # Também cobre rotas novas: cada uma precisa declarar o perfil exigido.
    finance = {**USER, "roles": ["finance"]}
    with patch.object(auth_service, "validate_token", return_value=finance), _sem_banco():
        result = unauthenticated_client.request(method, path, headers={"Authorization": "Bearer token"})
    assert (result.status_code, result.json()) == (403, SEM_PERFIL)


def _checagens_de_perfil(dependant: Dependant) -> list[Callable[[User], Awaitable[User]]]:
    return [
        check
        for dependency in dependant.dependencies
        for check in ([dependency.call] if getattr(dependency.call, "__name__", "") == "verificar_perfil" else [])
        + _checagens_de_perfil(dependency)
    ]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "route",
    [route for route in app.routes if isinstance(route, APIRoute) and route.path != "/health"],
    ids=lambda route: f"{sorted(route.methods)}{route.path}",
)
async def test_gestao_ativa_passa_na_checagem_de_perfil_de_toda_rota(route: APIRoute) -> None:
    # Static: covers every route without auth-service, database or a mocked service.
    checks = _checagens_de_perfil(route.dependant)
    assert checks
    for roles in (["management"], ["admin"]):
        user = User.model_validate({**USER, "roles": roles})
        for check in checks:
            assert await check(user) is user


@pytest.mark.parametrize(
    ("status", "content"),
    [*((status, b"segredo") for status in (401, 403, 404, 429, 500, 503)), (201, b"{}"), (204, b"")],
)
def test_rejeicao_do_auth_nao_executa_escrita(
    auth_backend: tuple[TestClient, AuthBackend], status: int, content: bytes,
) -> None:
    client, respond_with = auth_backend
    respond_with(lambda _: httpx.Response(status, content=content))
    with patch(DELETE_SERVICE) as delete:
        result = client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == (401 if status == 401 else 503)
    assert result.headers.get("WWW-Authenticate") == ("Bearer" if status == 401 else None)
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


@pytest.mark.xfail(reason="#285", strict=True, raises=AssertionError)
@pytest.mark.parametrize("handler", INVALID_AUTH_RESPONSES)
def test_auth_indisponivel_ou_resposta_invalida_responde_503(
    auth_backend: tuple[TestClient, AuthBackend], handler: Callable[[httpx.Request], httpx.Response],
) -> None:
    client, respond_with = auth_backend
    respond_with(handler)
    with patch(DELETE_SERVICE):
        result = client.delete(DELETE_PATH, headers={"Authorization": "Bearer token"})
    assert result.status_code == 503


WRITES = [
    ("POST", "/financiadores/", {"cnpj": "12345678000190", "nome": "Teste"}, "projetos.FinanciadorService.criar_financiador"),
    ("PUT", DELETE_PATH, {"nome": "Teste"}, "projetos.FinanciadorService.atualizar_financiador"),
    ("DELETE", DELETE_PATH, None, "projetos.FinanciadorService.deletar_financiador"),
    ("PATCH", "/participacoes-atividade/11122233344/3?presenca=true", None, "atividades.ParticipacaoPessoaAtividadeService.marcar_presenca_atividade"),
]


@pytest.mark.parametrize(("method", "path", "payload", "service"), WRITES)
def test_todos_os_metodos_de_escrita_exigem_autenticacao(
    unauthenticated_client: TestClient, method: str, path: str, payload: Any, service: str,
) -> None:
    with patch(f"management_service.api.{service}") as write:
        unauthenticated_client.request(method, path, json=payload)
    write.assert_not_called()


@pytest.mark.parametrize(
    ("method", "path", "payload"), [("GET", "/projetos/", None), *(write[:3] for write in WRITES)],
)
def test_rota_sem_token_responde_401(
    unauthenticated_client: TestClient, method: str, path: str, payload: Any,
) -> None:
    result = unauthenticated_client.request(method, path, json=payload)
    assert (result.status_code, result.json()) == (401, SEM_TOKEN)
    assert result.headers["WWW-Authenticate"] == "Bearer"


def test_leitura_exige_token_e_preflight_nao(unauthenticated_client: TestClient) -> None:
    # GET /projetos/ deixou de ser aberto: o financial-service repassa o Bearer do usuário (#264).
    with (
        patch.object(auth_service, "validate_token") as validate,
        patch("management_service.api.projetos.ProjetoService.listar_projetos", return_value=[]) as listar,
    ):
        unauthenticated_client.get("/projetos/")
        result = unauthenticated_client.options(
            DELETE_PATH,
            headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "DELETE"},
        )
        assert result.status_code == 200
    validate.assert_not_called()
    listar.assert_not_called()


def test_preflight_aceita_qualquer_origem_sem_credenciais(unauthenticated_client: TestClient) -> None:
    # A sessão vai no header Authorization, nunca em cookie: o front no Pages chama de outra origem.
    result = unauthenticated_client.options(
        DELETE_PATH,
        headers={"Origin": "https://mdca.pages.dev", "Access-Control-Request-Method": "DELETE"},
    )
    assert result.status_code == 200
    assert result.headers["Access-Control-Allow-Origin"] == "*"
    assert "Access-Control-Allow-Credentials" not in result.headers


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
