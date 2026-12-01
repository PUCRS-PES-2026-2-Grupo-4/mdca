from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

# Importar core.audit antes de main gera import circular.
from management_service.main import app, audit_actor

# isort: split
from management_service.core.audit import require_delete_reason


def test_health_check() -> None:
    client = TestClient(app)
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy", "service": "management-service"}


def test_rota_protegida_sem_token_e_recusada() -> None:
    response = TestClient(app).get("/educandos/")
    # Código e mensagem exatos variam: #290 troca 403 por 401 com WWW-Authenticate.
    assert response.status_code in (401, 403)
    assert isinstance(response.json().get("error"), str)


def test_somente_health_dispensa_autenticacao_e_auditoria() -> None:
    sem_audit = {
        route.path
        for route in app.routes
        if isinstance(route, APIRoute)
        and audit_actor not in (dep.call for dep in route.dependant.dependencies)
    }
    assert sem_audit == {"/health"}


def test_audit_actor_precede_require_delete_reason() -> None:
    # audit_actor recria o AuditContext; require_delete_reason acrescenta action/reason a ele.
    rotas = [route for route in app.routes if isinstance(route, APIRoute)]
    com_reason = [
        route
        for route in rotas
        if require_delete_reason in (dep.call for dep in route.dependant.dependencies)
    ]
    assert com_reason
    for route in com_reason:
        calls = [dep.call for dep in route.dependant.dependencies]
        assert calls.index(audit_actor) < calls.index(require_delete_reason), route.path
