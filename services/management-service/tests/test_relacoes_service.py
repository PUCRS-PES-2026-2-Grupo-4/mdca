"""Tradução de erros de integridade do Postgres nos serviços de relacionamento."""

from unittest.mock import MagicMock, patch

import pytest
from psycopg.errors import ForeignKeyViolation, UniqueViolation

from management_service.core.exceptions import ConflictError, NotFoundError
from management_service.services.atividade import ParticipacaoPessoaAtividadeService
from management_service.services.educando import DoencaCronicaService, ResponsabilidadeService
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


class TestDoencaCronicaService:
    @patch("management_service.services.educando.get_cursor")
    def test_atualizar_so_campos_informados(self, mock_get_cursor: MagicMock) -> None:
        cursor = _cursor(mock_get_cursor)
        cursor.fetchone.return_value = {"id": 7}

        DoencaCronicaService.atualizar_doenca_cronica(7, {"observacoes": "x"})

        sql, params = cursor.execute.call_args.args
        assert "observacoes = %(observacoes)s" in sql
        assert "medicamento_continuo" not in sql
        assert params == {"observacoes": "x", "id_target": 7}

    @patch("management_service.services.educando.get_cursor")
    def test_atualizar_inexistente(self, mock_get_cursor: MagicMock) -> None:
        _cursor(mock_get_cursor).fetchone.return_value = None

        with pytest.raises(NotFoundError):
            DoencaCronicaService.atualizar_doenca_cronica(99, {"observacoes": "x"})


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
