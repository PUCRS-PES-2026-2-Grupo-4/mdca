from typing import Any
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from management_service.core.exceptions import ConflictError, NotFoundError, ReferenciaInvalidaError

SERVICE = "management_service.api.funcionarios.FuncionarioService"


class TestFuncionariosAPI:
    @patch(f"{SERVICE}.listar_funcionarios")
    def test_listar_devolve_lista_simples_em_camel_case(
        self, mock_listar: MagicMock, client: TestClient, funcionario_row: dict[str, Any]
    ) -> None:
        mock_listar.return_value = [funcionario_row]

        response = client.get("/funcionarios/")

        assert response.status_code == 200
        item = response.json()[0]
        assert item["escolaridadeNivel"] == "Superior"
        assert item["projetos"] == [{"id": 1, "nome": "Esporte"}, {"id": 2, "nome": "Reforço"}]
        # Campo sem valor vem como null, nunca omitido.
        assert item["telefoneFixo"] is None

    @patch(f"{SERVICE}.buscar_funcionario_por_cpf")
    @patch(f"{SERVICE}.criar_funcionario")
    def test_criar_com_corpo_plano_normaliza_documentos(
        self,
        mock_criar: MagicMock,
        mock_buscar: MagicMock,
        client: TestClient,
        funcionario_payload: dict[str, Any],
        funcionario_row: dict[str, Any],
    ) -> None:
        mock_criar.return_value = "12345678900"
        mock_buscar.return_value = funcionario_row

        response = client.post("/funcionarios/", json=funcionario_payload)

        assert response.status_code == 201
        assert response.json()["cpf"] == "12345678900"
        cpf, dados = mock_criar.call_args.args
        assert cpf == "12345678900"
        assert dados["cnpj"] == "12345678000190"
        assert dados["escolaridade_nivel"] == "Superior"
        assert dados["projeto_ids"] == [1, 2]

    def test_criar_sem_nome_responde_400(self, client: TestClient) -> None:
        response = client.post("/funcionarios/", json={"cpf": "12345678900"})

        assert response.status_code == 400
        assert "nome" in response.json()["error"]

    def test_criar_com_tipo_invalido_responde_400(self, client: TestClient, funcionario_payload: dict[str, Any]) -> None:
        response = client.post("/funcionarios/", json={**funcionario_payload, "tipo": "estagiario"})

        assert response.status_code == 400

    def test_criar_com_cpf_curto_responde_400(self, client: TestClient, funcionario_payload: dict[str, Any]) -> None:
        response = client.post("/funcionarios/", json={**funcionario_payload, "cpf": "123"})

        assert response.status_code == 400
        assert "CPF" in response.json()["error"]

    @patch(f"{SERVICE}.criar_funcionario")
    def test_criar_duplicado_responde_409(
        self, mock_criar: MagicMock, client: TestClient, funcionario_payload: dict[str, Any]
    ) -> None:
        mock_criar.side_effect = ConflictError("Funcionário", "12345678900")

        response = client.post("/funcionarios/", json=funcionario_payload)

        assert response.status_code == 409
        assert isinstance(response.json()["error"], str)

    @patch(f"{SERVICE}.criar_funcionario")
    def test_criar_com_projeto_inexistente_responde_422(
        self, mock_criar: MagicMock, client: TestClient, funcionario_payload: dict[str, Any]
    ) -> None:
        mock_criar.side_effect = ReferenciaInvalidaError("Projeto", "99")

        response = client.post("/funcionarios/", json=funcionario_payload)

        assert response.status_code == 422
        assert response.json() == {"error": "Projeto não encontrado: 99"}

    @patch(f"{SERVICE}.buscar_funcionario_por_cpf")
    @patch(f"{SERVICE}.atualizar_funcionario")
    def test_put_substitui_o_item_inteiro(
        self, mock_atualizar: MagicMock, mock_buscar: MagicMock, client: TestClient, funcionario_row: dict[str, Any]
    ) -> None:
        mock_buscar.return_value = funcionario_row

        response = client.put("/funcionarios/123.456.789-00", json={"nome": "João Silva"})

        assert response.status_code == 200
        cpf, dados = mock_atualizar.call_args.args
        assert cpf == "12345678900"
        # O que não veio no corpo vira null / lista vazia.
        assert dados["email"] is None
        assert dados["tipo"] is None
        assert dados["projeto_ids"] == []

    @patch(f"{SERVICE}.buscar_funcionario_por_cpf")
    def test_buscar_inexistente_responde_404(self, mock_buscar: MagicMock, client: TestClient) -> None:
        mock_buscar.side_effect = NotFoundError("Funcionário", "12345678900")

        response = client.get("/funcionarios/12345678900")

        assert response.status_code == 404
        assert response.json() == {"error": "Funcionário não encontrado: 12345678900"}

    @patch(f"{SERVICE}.deletar_funcionario")
    def test_deletar_normaliza_cpf_do_caminho(self, mock_deletar: MagicMock, client: TestClient) -> None:
        response = client.delete("/funcionarios/123.456.789-00", params={"reason": "teste"})

        assert response.status_code == 204
        mock_deletar.assert_called_once_with("12345678900")
