from decimal import Decimal
from typing import Any
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from management_service.core.exceptions import ConflictError

SERVICE = "management_service.api.educandos.EducandoService"


class TestEducandosAPI:
    @patch(f"{SERVICE}.listar_educandos")
    def test_listar(self, mock_listar: MagicMock, client: TestClient, educando_row: dict[str, Any]) -> None:
        mock_listar.return_value = [educando_row]

        response = client.get("/educandos/")

        assert response.status_code == 200
        item = response.json()[0]
        assert item["dataIngresso"] == "2026-03-10"
        assert item["rendaFamiliar"] == "1850.50"  # dinheiro sai como string decimal
        assert item["responsaveis"][0]["vinculo"] == "Mãe"
        assert item["projetos"] == [{"id": 3, "nome": "Tecnologia"}]

    @patch(f"{SERVICE}.buscar_educando_por_cpf")
    @patch(f"{SERVICE}.criar_educando")
    def test_criar(
        self,
        mock_criar: MagicMock,
        mock_buscar: MagicMock,
        client: TestClient,
        educando_payload: dict[str, Any],
        educando_row: dict[str, Any],
    ) -> None:
        mock_criar.return_value = "11122233344"
        mock_buscar.return_value = educando_row

        response = client.post("/educandos/", json=educando_payload)

        assert response.status_code == 201
        cpf, dados = mock_criar.call_args.args
        assert cpf == "11122233344"
        assert dados["renda_familiar"] == Decimal("1850.50")
        assert dados["responsaveis"][0]["cpf"] == "55566677788"
        assert dados["projeto_ids"] == [3]

    def test_criar_sem_nascimento_responde_400(self, client: TestClient, educando_payload: dict[str, Any]) -> None:
        corpo = {chave: valor for chave, valor in educando_payload.items() if chave != "nascimento"}

        response = client.post("/educandos/", json=corpo)

        assert response.status_code == 400
        assert "nascimento" in response.json()["error"]

    @patch(f"{SERVICE}.criar_educando")
    def test_criar_duplicado_responde_409(
        self, mock_criar: MagicMock, client: TestClient, educando_payload: dict[str, Any]
    ) -> None:
        mock_criar.side_effect = ConflictError("Educando", "11122233344")

        response = client.post("/educandos/", json=educando_payload)

        assert response.status_code == 409

    @patch(f"{SERVICE}.buscar_educando_por_cpf")
    @patch(f"{SERVICE}.atualizar_educando")
    def test_put_sem_listas_esvazia_vinculos(
        self, mock_atualizar: MagicMock, mock_buscar: MagicMock, client: TestClient, educando_row: dict[str, Any]
    ) -> None:
        mock_buscar.return_value = educando_row

        response = client.put("/educandos/111.222.333-44", json={"nome": "Maria", "nascimento": "2013-04-18"})

        assert response.status_code == 200
        cpf, dados = mock_atualizar.call_args.args
        assert cpf == "11122233344"
        assert dados["responsaveis"] == []
        assert dados["projeto_ids"] == []
        assert dados["status"] == "ativo"
