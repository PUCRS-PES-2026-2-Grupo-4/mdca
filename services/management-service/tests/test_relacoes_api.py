"""Rotas de relacionamento: devem devolver a relação persistida (e não uma mensagem)."""

from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from management_service.core.exceptions import ConflictError, NotFoundError

EDUCANDO_CPF = "123.456.789-00"
RESPONSAVEL_CPF = "987.654.321-00"


class TestResponsabilidadesAPI:
    @patch("management_service.api.educandos.ResponsabilidadeService.buscar_responsabilidade")
    @patch("management_service.api.educandos.ResponsabilidadeService.vincular_responsavel")
    def test_vincular_retorna_relacao(self, mock_vincular: MagicMock, mock_buscar: MagicMock, client: TestClient) -> None:
        mock_buscar.return_value = {
            "educando_cpf": EDUCANDO_CPF,
            "responsavel_cpf": RESPONSAVEL_CPF,
            "responsavel_nome": "Maria Silva",
            "vinculo": "Mãe",
            "profissao": None,
            "telefone_trabalho": None,
        }

        response = client.post("/responsabilidades/", json={
            "educando_cpf": EDUCANDO_CPF, "responsavel_cpf": RESPONSAVEL_CPF, "vinculo": "Mãe",
        })

        assert response.status_code == 201
        assert response.json()["educando_cpf"] == EDUCANDO_CPF
        assert response.json()["responsavel_nome"] == "Maria Silva"
        mock_vincular.assert_called_once_with(EDUCANDO_CPF, RESPONSAVEL_CPF, "Mãe")
        mock_buscar.assert_called_once_with(EDUCANDO_CPF, RESPONSAVEL_CPF)

    @patch("management_service.api.educandos.ResponsabilidadeService.vincular_responsavel")
    def test_vincular_duplicado_retorna_409(self, mock_vincular: MagicMock, client: TestClient) -> None:
        mock_vincular.side_effect = ConflictError("Responsabilidade", f"{EDUCANDO_CPF} / {RESPONSAVEL_CPF}")

        response = client.post("/responsabilidades/", json={
            "educando_cpf": EDUCANDO_CPF, "responsavel_cpf": RESPONSAVEL_CPF, "vinculo": "Mãe",
        })

        assert response.status_code == 409
        assert response.json()["error"]["code"] == "CONFLICT"


class TestParticipacoesProjetoAPI:
    @patch("management_service.api.projetos.ParticipacaoPessoaProjetoService.buscar_participacao")
    @patch("management_service.api.projetos.ParticipacaoPessoaProjetoService.vincular_pessoa_projeto")
    def test_vincular_retorna_relacao(self, mock_vincular: MagicMock, mock_buscar: MagicMock, client: TestClient) -> None:
        mock_buscar.return_value = {
            "projeto_id": 1, "cpf": EDUCANDO_CPF, "nome": "Bruno", "email": None, "celular": None,
        }

        response = client.post("/participacoes-projeto/", json={"pessoa_cpf": EDUCANDO_CPF, "projeto_id": 1})

        assert response.status_code == 201
        assert response.json()["projeto_id"] == 1
        assert response.json()["cpf"] == EDUCANDO_CPF
        mock_buscar.assert_called_once_with(EDUCANDO_CPF, 1)

    @patch("management_service.api.projetos.ParticipacaoPessoaProjetoService.vincular_pessoa_projeto")
    def test_vincular_referencia_inexistente_retorna_404(self, mock_vincular: MagicMock, client: TestClient) -> None:
        mock_vincular.side_effect = NotFoundError("Pessoa ou projeto", f"{EDUCANDO_CPF} / projeto 99")

        response = client.post("/participacoes-projeto/", json={"pessoa_cpf": EDUCANDO_CPF, "projeto_id": 99})

        assert response.status_code == 404


class TestParticipacoesAtividadeAPI:
    PARTICIPACAO = {
        "atividade_id": 3,
        "atividade_titulo": "Oficina",
        "pessoa_cpf": EDUCANDO_CPF,
        "pessoa_nome": "Bruno",
        "presenca": True,
    }

    @patch("management_service.api.atividades.ParticipacaoPessoaAtividadeService.buscar_participacao")
    @patch("management_service.api.atividades.ParticipacaoPessoaAtividadeService.registrar_participante_atividade")
    def test_registrar_retorna_relacao(self, mock_registrar: MagicMock, mock_buscar: MagicMock, client: TestClient) -> None:
        mock_buscar.return_value = self.PARTICIPACAO

        response = client.post("/participacoes-atividade/", json={
            "pessoa_cpf": EDUCANDO_CPF, "atividade_id": 3, "presenca": True,
        })

        assert response.status_code == 201
        assert response.json() == self.PARTICIPACAO

    @patch("management_service.api.atividades.ParticipacaoPessoaAtividadeService.buscar_participacao")
    @patch("management_service.api.atividades.ParticipacaoPessoaAtividadeService.marcar_presenca_atividade")
    def test_marcar_presenca_retorna_relacao(self, mock_marcar: MagicMock, mock_buscar: MagicMock, client: TestClient) -> None:
        mock_buscar.return_value = self.PARTICIPACAO

        response = client.patch(f"/participacoes-atividade/{EDUCANDO_CPF}/3?presenca=true")

        assert response.status_code == 200
        assert response.json()["presenca"] is True
        mock_marcar.assert_called_once_with(EDUCANDO_CPF, 3, True)

    @patch("management_service.api.atividades.ParticipacaoPessoaAtividadeService.marcar_presenca_atividade")
    def test_marcar_presenca_inexistente_retorna_404(self, mock_marcar: MagicMock, client: TestClient) -> None:
        mock_marcar.side_effect = NotFoundError("Participação em atividade", f"{EDUCANDO_CPF} / atividade 3")

        response = client.patch(f"/participacoes-atividade/{EDUCANDO_CPF}/3?presenca=true")

        assert response.status_code == 404
