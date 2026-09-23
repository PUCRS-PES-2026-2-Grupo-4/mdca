from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from management_service.main import app


@pytest.fixture
def client():
    with TestClient(app) as client:
        yield client


class TestFuncionariosAPI:
    @patch("management_service.api.funcionarios.FuncionarioService.criar_funcionario")
    @patch("management_service.api.funcionarios.FuncionarioService.buscar_funcionario_por_cpf")
    def test_criar_funcionario_success(self, mock_buscar, mock_criar, client, sample_pessoa_data, sample_funcionario_data):
        mock_criar.return_value = sample_pessoa_data["cpf"]
        mock_buscar.return_value = {
            "cpf": sample_pessoa_data["cpf"],
            "nome": sample_pessoa_data["nome"],
            "cnpj": sample_funcionario_data["cnpj"],
            "ctps": sample_funcionario_data["ctps"],
        }

        response = client.post("/funcionarios/", json={
            "pessoa": sample_pessoa_data,
            "funcionario": sample_funcionario_data
        })

        assert response.status_code == 201
        assert response.json()["cpf"] == sample_pessoa_data["cpf"]

    @patch("management_service.api.funcionarios.FuncionarioService.criar_funcionario")
    def test_criar_funcionario_conflict(self, mock_criar, client, sample_pessoa_data, sample_funcionario_data):
        from management_service.core.exceptions import ConflictError
        mock_criar.side_effect = ConflictError("Funcionário", sample_pessoa_data["cpf"])

        response = client.post("/funcionarios/", json={
            "pessoa": sample_pessoa_data,
            "funcionario": sample_funcionario_data
        })

        assert response.status_code == 409

    @patch("management_service.api.funcionarios.FuncionarioService.buscar_funcionario_por_cpf")
    def test_buscar_funcionario_success(self, mock_buscar, client):
        mock_buscar.return_value = {
            "cpf": "123.456.789-00",
            "nome": "João Silva",
            "cnpj": "12.345.678/0001-90",
            "ctps": "1234567/SP",
        }

        response = client.get("/funcionarios/123.456.789-00")

        assert response.status_code == 200
        assert response.json()["cpf"] == "123.456.789-00"

    @patch("management_service.api.funcionarios.FuncionarioService.buscar_funcionario_por_cpf")
    def test_buscar_funcionario_not_found(self, mock_buscar, client):
        from management_service.core.exceptions import NotFoundError
        mock_buscar.side_effect = NotFoundError("Funcionário", "123.456.789-00")

        response = client.get("/funcionarios/123.456.789-00")

        assert response.status_code == 404

    @patch("management_service.api.funcionarios.FuncionarioService.listar_funcionarios")
    def test_listar_funcionarios(self, mock_listar, client):
        mock_listar.return_value = [
            {"cpf": "123.456.789-00", "nome": "João Silva", "email": "joao@email.com"},
        ]

        response = client.get("/funcionarios/")

        assert response.status_code == 200
        assert len(response.json()) == 1

    @patch("management_service.api.funcionarios.FuncionarioService.atualizar_funcionario")
    @patch("management_service.api.funcionarios.FuncionarioService.buscar_funcionario_por_cpf")
    def test_atualizar_funcionario_success(self, mock_buscar, mock_atualizar, client):
        mock_buscar.return_value = {
            "cpf": "123.456.789-00",
            "nome": "João Silva Atualizado",
            "cnpj": "12.345.678/0001-90",
            "ctps": "1234567/SP",
        }

        response = client.patch("/funcionarios/123.456.789-00", json={
            "pessoa": {"nome": "João Silva Atualizado"}
        })

        assert response.status_code == 200
        assert response.json()["nome"] == "João Silva Atualizado"

    @patch("management_service.api.funcionarios.FuncionarioService.deletar_funcionario")
    def test_deletar_funcionario_success(self, mock_deletar, client):
        response = client.delete("/funcionarios/123.456.789-00")

        assert response.status_code == 204
        mock_deletar.assert_called_once_with("123.456.789-00")

    @patch("management_service.api.funcionarios.FuncionarioService.deletar_funcionario")
    def test_deletar_funcionario_not_found(self, mock_deletar, client):
        from management_service.core.exceptions import NotFoundError
        mock_deletar.side_effect = NotFoundError("Funcionário", "123.456.789-00")

        response = client.delete("/funcionarios/123.456.789-00")

        assert response.status_code == 404
