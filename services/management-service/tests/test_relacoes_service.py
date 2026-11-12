"""Tradução de erros de integridade do Postgres nos serviços de relacionamento."""

from unittest.mock import MagicMock, patch

import pytest
from psycopg.errors import ForeignKeyViolation, UniqueViolation

from management_service.core.exceptions import (
    ConflictError,
    NotFoundError,
    ParticipacaoNaoPermitidaError,
)
from management_service.services.atividade import ParticipacaoPessoaAtividadeService
from management_service.services.educando import ResponsabilidadeService
from management_service.services.projeto import ParticipacaoPessoaProjetoService


def _cursor(mock_get_cursor: MagicMock) -> MagicMock:
    cursor = MagicMock()
    mock_get_cursor.return_value.__enter__.return_value = cursor
    return cursor


class TestResponsabilidadeService:
    @patch("management_service.services.educando.get_cursor")
    def test_duplicado_vira_conflict(self, mock_get_cursor: MagicMock) -> None:
        _cursor(mock_get_cursor).execute.side_effect = UniqueViolation("duplicate key")

        with pytest.raises(ConflictError):
            ResponsabilidadeService.vincular_responsavel("123.456.789-00", "987.654.321-00", "Mãe")

    @patch("management_service.services.educando.get_cursor")
    def test_fk_inexistente_vira_not_found(self, mock_get_cursor: MagicMock) -> None:
        _cursor(mock_get_cursor).execute.side_effect = ForeignKeyViolation("violates foreign key")

        with pytest.raises(NotFoundError):
            ResponsabilidadeService.vincular_responsavel("123.456.789-00", "987.654.321-00", "Mãe")

    @patch("management_service.services.educando.get_cursor")
    def test_buscar_inexistente(self, mock_get_cursor: MagicMock) -> None:
        _cursor(mock_get_cursor).fetchone.return_value = None

        with pytest.raises(NotFoundError):
            ResponsabilidadeService.buscar_responsabilidade("123.456.789-00", "987.654.321-00")


class TestParticipacaoProjetoService:
    @patch("management_service.services.projeto.get_cursor")
    def test_duplicado_vira_conflict(self, mock_get_cursor: MagicMock) -> None:
        _cursor(mock_get_cursor).execute.side_effect = UniqueViolation("duplicate key")

        with pytest.raises(ConflictError):
            ParticipacaoPessoaProjetoService.vincular_pessoa_projeto("123.456.789-00", 1)


class TestParticipacaoAtividadeService:
    @patch("management_service.services.atividade.get_cursor")
    def test_marcar_presenca_inexistente(self, mock_get_cursor: MagicMock) -> None:
        _cursor(mock_get_cursor).rowcount = 0

        with pytest.raises(NotFoundError):
            ParticipacaoPessoaAtividadeService.marcar_presenca_atividade("123.456.789-00", 3, True)

    @patch("management_service.services.atividade.get_cursor")
    def test_registrar_atividade_inexistente(self, mock_get_cursor: MagicMock) -> None:
        _cursor(mock_get_cursor).fetchone.return_value = None

        with pytest.raises(NotFoundError):
            ParticipacaoPessoaAtividadeService.registrar_participante_atividade("12345678900", 3)

    @patch("management_service.services.atividade.get_cursor")
    def test_registrar_quem_nao_e_educando_e_recusado(self, mock_get_cursor: MagicMock) -> None:
        cursor = _cursor(mock_get_cursor)
        cursor.fetchone.return_value = {"projeto_id": None, "educando": False, "no_projeto": True}

        with pytest.raises(ParticipacaoNaoPermitidaError, match="Só educandos"):
            ParticipacaoPessoaAtividadeService.registrar_participante_atividade("12345678900", 3)
        assert cursor.execute.call_count == 1  # não chega a inserir

    @patch("management_service.services.atividade.get_cursor")
    def test_registrar_educando_fora_do_projeto_e_recusado(self, mock_get_cursor: MagicMock) -> None:
        cursor = _cursor(mock_get_cursor)
        cursor.fetchone.return_value = {"projeto_id": 7, "educando": True, "no_projeto": False}

        with pytest.raises(ParticipacaoNaoPermitidaError, match="projeto 7"):
            ParticipacaoPessoaAtividadeService.registrar_participante_atividade("12345678900", 3)
        assert cursor.execute.call_count == 1

    @patch("management_service.services.atividade.get_cursor")
    def test_registrar_educando_do_projeto_entra_ausente(self, mock_get_cursor: MagicMock) -> None:
        cursor = _cursor(mock_get_cursor)
        cursor.fetchone.return_value = {"projeto_id": 7, "educando": True, "no_projeto": True}

        ParticipacaoPessoaAtividadeService.registrar_participante_atividade("12345678900", 3)

        sql, parametros = cursor.execute.call_args.args
        assert sql.startswith("INSERT INTO participacao_pessoa_atividade")
        assert parametros == ("12345678900", 3, False)

