from datetime import date
from typing import Any
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from management_service.core.exceptions import ConflictError, NotFoundError, ReferenciaInvalidaError

PROJETOS = "management_service.api.projetos.ProjetoService"
FINANCIADORES = "management_service.api.projetos.FinanciadorService"


class TestProjetosAPI:
    @patch(f"{PROJETOS}.listar_projetos")
    def test_listar_devolve_lista_simples(
        self, mock_listar: MagicMock, client: TestClient, projeto_row: dict[str, Any]
    ) -> None:
        # O financial-service lê `id` e `nome` desta lista: o formato não pode virar objeto.
        mock_listar.return_value = [projeto_row]

        response = client.get("/projetos/")

        assert response.status_code == 200
        assert response.json() == [
            {
                "id": 12,
                "nome": "Tecnologia na Escola",
                "tipo": "Projeto",
                "dataInicio": "2026-03-01",
                "dataFim": "2026-12-15",
                "situacao": "em_andamento",
                "financiadorCnpj": "12345678000190",
                "financiadorNome": "Fundação ABC",
                "totalParticipantes": 35,
            }
        ]

    @patch(f"{PROJETOS}.listar_projetos")
    def test_listar_repassa_os_filtros(self, mock_listar: MagicMock, client: TestClient) -> None:
        mock_listar.return_value = []

        response = client.get(
            "/projetos/",
            params={
                "nome": " tec ",
                "tipo": "Projeto,Programa",
                "financiadorCnpj": "12.345.678/0001-90,98765432000102",
                "periodo": "2026-05-01",
            },
        )

        assert response.status_code == 200
        mock_listar.assert_called_once_with(
            nome="tec",
            tipos=["Projeto", "Programa"],
            financiadores=["12345678000190", "98765432000102"],
            periodo=date(2026, 5, 1),
        )

    @patch(f"{PROJETOS}.listar_projetos")
    def test_listar_sem_filtros(self, mock_listar: MagicMock, client: TestClient) -> None:
        mock_listar.return_value = []

        client.get("/projetos/")

        mock_listar.assert_called_once_with(nome=None, tipos=[], financiadores=[], periodo=None)

    def test_periodo_invalido_responde_400(self, client: TestClient) -> None:
        response = client.get("/projetos/", params={"periodo": "maio"})

        assert response.status_code == 400
        assert "periodo" in response.json()["error"]

    @patch(f"{PROJETOS}.buscar_projeto_por_id")
    @patch(f"{PROJETOS}.criar_projeto")
    def test_criar(
        self,
        mock_criar: MagicMock,
        mock_buscar: MagicMock,
        client: TestClient,
        projeto_payload: dict[str, Any],
        projeto_row: dict[str, Any],
    ) -> None:
        mock_criar.return_value = 12
        mock_buscar.return_value = projeto_row

        response = client.post("/projetos/", json=projeto_payload)

        assert response.status_code == 201
        assert response.json()["id"] == 12
        dados = mock_criar.call_args.args[0]
        assert dados["financiador_cnpj"] == "12345678000190"
        assert dados["data_inicio"] == date(2026, 3, 1)

    def test_criar_com_fim_antes_do_inicio_responde_400(self, client: TestClient, projeto_payload: dict[str, Any]) -> None:
        response = client.post("/projetos/", json={**projeto_payload, "dataFim": "2026-01-01"})

        assert response.status_code == 400
        assert response.json() == {"error": "dataFim deve ser igual ou posterior a dataInicio"}

    def test_criar_sem_data_inicio_responde_400(self, client: TestClient) -> None:
        response = client.post("/projetos/", json={"nome": "Sem data"})

        assert response.status_code == 400
        assert "dataInicio" in response.json()["error"]

    @patch(f"{PROJETOS}.criar_projeto")
    def test_criar_com_financiador_inexistente_responde_422(
        self, mock_criar: MagicMock, client: TestClient, projeto_payload: dict[str, Any]
    ) -> None:
        mock_criar.side_effect = ReferenciaInvalidaError("Financiador", "12345678000190")

        response = client.post("/projetos/", json=projeto_payload)

        assert response.status_code == 422
        assert response.json() == {"error": "Financiador não encontrado: 12345678000190"}

    @patch(f"{PROJETOS}.buscar_projeto_por_id")
    @patch(f"{PROJETOS}.atualizar_projeto")
    def test_put_sem_campos_opcionais_limpa_os_valores(
        self, mock_atualizar: MagicMock, mock_buscar: MagicMock, client: TestClient, projeto_row: dict[str, Any]
    ) -> None:
        mock_buscar.return_value = projeto_row

        response = client.put("/projetos/12", json={"nome": "Tecnologia", "dataInicio": "2026-03-01"})

        assert response.status_code == 200
        projeto_id, dados = mock_atualizar.call_args.args
        assert projeto_id == 12
        assert dados["data_fim"] is None
        assert dados["financiador_cnpj"] is None
        assert dados["tipo"] is None

    @patch(f"{PROJETOS}.deletar_projeto")
    def test_deletar_inexistente_responde_404(self, mock_deletar: MagicMock, client: TestClient) -> None:
        mock_deletar.side_effect = NotFoundError("Projeto", "99")

        response = client.delete("/projetos/99", params={"reason": "teste"})

        assert response.status_code == 404
        assert response.json() == {"error": "Projeto não encontrado: 99"}


class TestFinanciadoresAPI:
    @patch(f"{FINANCIADORES}.listar_financiadores")
    def test_listar(self, mock_listar: MagicMock, client: TestClient) -> None:
        mock_listar.return_value = [{"cnpj": "12345678000190", "nome": "Fundação ABC", "representante": None}]

        response = client.get("/financiadores/")

        assert response.status_code == 200
        assert response.json()[0]["cnpj"] == "12345678000190"
        assert response.json()[0]["enderecoCep"] is None

    @patch(f"{FINANCIADORES}.buscar_financiador_por_cnpj")
    @patch(f"{FINANCIADORES}.atualizar_financiador")
    def test_put_substitui_o_item_inteiro(
        self, mock_atualizar: MagicMock, mock_buscar: MagicMock, client: TestClient
    ) -> None:
        mock_buscar.return_value = {"cnpj": "12345678000190", "nome": "Nova"}

        response = client.put("/financiadores/12345678000190", json={"nome": "Nova"})

        assert response.status_code == 200
        cnpj, dados = mock_atualizar.call_args.args
        assert cnpj == "12345678000190"
        assert dados["telefone"] is None

    @patch(f"{FINANCIADORES}.deletar_financiador")
    def test_deletar_com_projetos_responde_409(self, mock_deletar: MagicMock, client: TestClient) -> None:
        mock_deletar.side_effect = ConflictError("Financiador", "12345678000190", "Há projetos vinculados.")

        response = client.delete("/financiadores/12345678000190", params={"reason": "teste"})

        assert response.status_code == 409
