from datetime import datetime
from typing import Any
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from management_service.core.exceptions import ReferenciaInvalidaError

SERVICE = "management_service.api.atividades.AtividadeService"


class TestAtividadesAPI:
    @patch(f"{SERVICE}.listar_atividades")
    def test_listar(self, mock_listar: MagicMock, client: TestClient, atividade_row: dict[str, Any]) -> None:
        mock_listar.return_value = [atividade_row]

        response = client.get("/atividades/")

        assert response.status_code == 200
        assert response.json() == [
            {
                "id": 301,
                "titulo": "Oficina de robótica",
                "dataHora": "2026-10-05T14:00:00Z",
                "projetoId": None,
                "projetoNome": None,
                "totalParticipantes": 22,
                "totalPresentes": 18,
            }
        ]

    @patch(f"{SERVICE}.buscar_atividade_por_id")
    @patch(f"{SERVICE}.criar_atividade")
    def test_criar_avulsa(
        self, mock_criar: MagicMock, mock_buscar: MagicMock, client: TestClient, atividade_row: dict[str, Any]
    ) -> None:
        mock_criar.return_value = 301
        mock_buscar.return_value = atividade_row

        response = client.post("/atividades/", json={"titulo": "Oficina de robótica", "dataHora": "2026-10-05T14:00:00Z"})

        assert response.status_code == 201
        assert response.json()["id"] == 301
        dados = mock_criar.call_args.args[0]
        assert dados["projeto_id"] is None
        assert dados["data_hora"] == datetime(2026, 10, 5, 14, 0)

    @patch(f"{SERVICE}.criar_atividade")
    def test_criar_com_projeto_inexistente_responde_422(self, mock_criar: MagicMock, client: TestClient) -> None:
        mock_criar.side_effect = ReferenciaInvalidaError("Projeto", "99")

        response = client.post(
            "/atividades/", json={"titulo": "Oficina", "dataHora": "2026-10-05T14:00:00Z", "projetoId": 99}
        )

        assert response.status_code == 422

    def test_criar_sem_titulo_responde_400(self, client: TestClient) -> None:
        response = client.post("/atividades/", json={"dataHora": "2026-10-05T14:00:00Z"})

        assert response.status_code == 400

    @patch(f"{SERVICE}.buscar_atividade_por_id")
    @patch(f"{SERVICE}.atualizar_atividade")
    def test_put_sem_projeto_desvincula(
        self, mock_atualizar: MagicMock, mock_buscar: MagicMock, client: TestClient, atividade_row: dict[str, Any]
    ) -> None:
        mock_buscar.return_value = atividade_row

        response = client.put("/atividades/301", json={"titulo": "Oficina", "dataHora": "2026-10-05T14:00:00Z"})

        assert response.status_code == 200
        atividade_id, dados = mock_atualizar.call_args.args
        assert atividade_id == 301
        assert dados["projeto_id"] is None
