from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

# Importar core.audit antes de main gera import circular.
from management_service.main import app, audit_actor


def test_health_check() -> None:
    client = TestClient(app)
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy", "service": "management-service"}


def test_rota_protegida_sem_token_e_recusada() -> None:
    response = TestClient(app).get("/educandos")
    assert response.status_code == 403
    assert response.json() == {"error": "Not authenticated"}


def test_somente_health_dispensa_autenticacao_e_auditoria() -> None:
    sem_audit = {
        route.path
        for route in app.routes
        if isinstance(route, APIRoute)
        and audit_actor not in (dep.call for dep in route.dependant.dependencies)
    }
    assert sem_audit == {"/health"}
