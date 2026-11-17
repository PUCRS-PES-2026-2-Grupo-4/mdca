from datetime import date
from unittest.mock import MagicMock, patch

import pytest
from psycopg.errors import ForeignKeyViolation

from management_service.core.exceptions import ConflictError, NotFoundError, ReferenciaInvalidaError
from management_service.services.projeto import FinanciadorService, ProjetoService

GET_CURSOR = "management_service.services.projeto.get_cursor"


def cursor_falso(mock_get_cursor: MagicMock) -> MagicMock:
    cursor = MagicMock()
    mock_get_cursor.return_value.__enter__.return_value = cursor
    return cursor


class TestListarProjetos:
    @patch(GET_CURSOR)
    def test_sem_filtros_nao_tem_condicoes(self, mock_get_cursor: MagicMock) -> None:
        cursor = cursor_falso(mock_get_cursor)
        cursor.fetchall.return_value = []

        ProjetoService.listar_projetos()

        sql, parametros = cursor.execute.call_args.args
        assert "%(" not in sql
        assert parametros is None

    @patch(GET_CURSOR)
    def test_filtros_viram_condicoes_com_parametros(self, mock_get_cursor: MagicMock) -> None:
        cursor = cursor_falso(mock_get_cursor)
        cursor.fetchall.return_value = []

        ProjetoService.listar_projetos(
            nome="50%_off", tipos=["Projeto"], financiadores=["12345678000190"], periodo=date(2026, 2, 10)
        )

        sql, parametros = cursor.execute.call_args.args
        assert "p.nome ILIKE %(nome)s" in sql
        assert "p.tipo = ANY(%(tipos)s)" in sql
        assert "p.financiador_cnpj = ANY(%(financiadores)s)" in sql
        # O texto da busca é literal: % e _ não viram curinga.
        assert parametros["nome"] == "%50\\%\\_off%"
        assert parametros["inicio_mes"] == date(2026, 2, 1)
        assert parametros["fim_mes"] == date(2026, 2, 28)


class TestEscritasDeProjeto:
    @patch(GET_CURSOR)
    def test_criar_com_financiador_inexistente_vira_referencia_invalida(self, mock_get_cursor: MagicMock) -> None:
        cursor_falso(mock_get_cursor).execute.side_effect = ForeignKeyViolation("fk")

        with pytest.raises(ReferenciaInvalidaError):
            ProjetoService.criar_projeto({"nome": "P", "data_inicio": date(2026, 1, 1), "financiador_cnpj": "1"})

    @patch(GET_CURSOR)
    def test_atualizar_grava_todas_as_colunas(self, mock_get_cursor: MagicMock) -> None:
        cursor = cursor_falso(mock_get_cursor)
        cursor.rowcount = 1

        ProjetoService.atualizar_projeto(5, {"nome": "P", "data_inicio": date(2026, 1, 1)})

        _, parametros = cursor.execute.call_args.args
        assert parametros == {
            "nome": "P",
            "tipo": None,
            "data_inicio": date(2026, 1, 1),
            "data_fim": None,
            "financiador_cnpj": None,
            "id": 5,
        }

    @patch(GET_CURSOR)
    def test_deletar_nao_apaga_atividades(self, mock_get_cursor: MagicMock) -> None:
        cursor = cursor_falso(mock_get_cursor)
        cursor.rowcount = 1

        ProjetoService.deletar_projeto(5)

        sqls = [chamada.args[0] for chamada in cursor.execute.call_args_list]
        assert not any("atividade" in sql for sql in sqls)

    @patch(GET_CURSOR)
    def test_deletar_inexistente_vira_not_found(self, mock_get_cursor: MagicMock) -> None:
        cursor_falso(mock_get_cursor).rowcount = 0

        with pytest.raises(NotFoundError):
            ProjetoService.deletar_projeto(5)


class TestFinanciadorService:
    @patch(GET_CURSOR)
    def test_deletar_com_projetos_vira_conflict(self, mock_get_cursor: MagicMock) -> None:
        cursor_falso(mock_get_cursor).execute.side_effect = ForeignKeyViolation("fk")

        with pytest.raises(ConflictError):
            FinanciadorService.deletar_financiador("12345678000190")
