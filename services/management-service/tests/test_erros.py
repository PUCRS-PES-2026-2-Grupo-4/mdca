"""Formato de erro do contrato: sempre `{ "error": "mensagem" }`, sem detalhes internos."""

from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from management_service.core.exceptions import DatabaseError
from management_service.main import app


def test_rota_inexistente_usa_formato_do_contrato(client: TestClient) -> None:
    response = client.get("/nao-existe")

    assert response.status_code == 404
    assert response.json() == {"error": "Not Found"}


def test_corpo_invalido_vira_400(client: TestClient) -> None:
    response = client.post("/projetos/", content="{nao e json", headers={"Content-Type": "application/json"})

    assert response.status_code == 400
    assert isinstance(response.json()["error"], str)


@patch("management_service.api.projetos.ProjetoService.listar_projetos")
def test_erro_de_banco_nao_vaza_detalhes(mock_listar: MagicMock, client: TestClient) -> None:
    mock_listar.side_effect = DatabaseError("falhou", Exception("senha do banco: segredo"))

    response = client.get("/projetos/")

    assert response.status_code == 500
    assert response.json() == {"error": "Erro interno do servidor."}


@pytest.mark.usefixtures("usuario")
@patch("management_service.api.projetos.ProjetoService.listar_projetos")
def test_excecao_inesperada_vira_500_generico(mock_listar: MagicMock) -> None:
    mock_listar.side_effect = RuntimeError('relation "projeto" does not exist')

    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.get("/projetos/")

    assert response.status_code == 500
    assert response.json() == {"error": "Erro interno do servidor."}
