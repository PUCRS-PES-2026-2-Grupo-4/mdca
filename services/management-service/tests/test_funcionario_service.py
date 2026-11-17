from typing import Any
from unittest.mock import MagicMock, patch

import pytest

from management_service.core.exceptions import ConflictError, NotFoundError, ReferenciaInvalidaError
from management_service.services.funcionario import FuncionarioService

GET_CURSOR = "management_service.services.funcionario.get_cursor"


def cursor_falso(mock_get_cursor: MagicMock) -> MagicMock:
    cursor = MagicMock()
    mock_get_cursor.return_value.__enter__.return_value = cursor
    return cursor

DADOS = {"nome": "João Silva", "tipo": "clt", "cnpj": None, "ctps": "123", "projeto_ids": [2, 1, 2]}


def _sqls(cursor: MagicMock) -> list[str]:
    return [" ".join(chamada.args[0].split()) for chamada in cursor.execute.call_args_list]


class TestFuncionarioService:
    @patch(GET_CURSOR)
    def test_criar_grava_pessoa_papel_e_projetos_numa_transacao(self, mock_get_cursor: MagicMock) -> None:
        cursor = cursor_falso(mock_get_cursor)
        cursor.fetchone.return_value = None  # ainda não é funcionário
        cursor.fetchall.return_value = [{"id": 1}, {"id": 2}]

        assert FuncionarioService.criar_funcionario("12345678900", DADOS) == "12345678900"

        assert mock_get_cursor.call_count == 1  # um único cursor = uma transação
        sqls = _sqls(cursor)
        assert any(s.startswith("INSERT INTO pessoa") and "ON CONFLICT (cpf) DO UPDATE" in s for s in sqls)
        assert any(s.startswith("INSERT INTO funcionario") for s in sqls)
        vinculos = [c.args[1] for c in cursor.execute.call_args_list if "INSERT INTO participacao_pessoa_projeto" in c.args[0]]
        assert vinculos == [("12345678900", 1), ("12345678900", 2)]

    @patch(GET_CURSOR)
    def test_criar_quando_ja_e_funcionario_vira_conflict(self, mock_get_cursor: MagicMock) -> None:
        cursor_falso(mock_get_cursor).fetchone.return_value = {"?column?": 1}

        with pytest.raises(ConflictError):
            FuncionarioService.criar_funcionario("12345678900", DADOS)

    @patch(GET_CURSOR)
    def test_criar_com_projeto_inexistente_vira_referencia_invalida(self, mock_get_cursor: MagicMock) -> None:
        cursor = cursor_falso(mock_get_cursor)
        cursor.fetchone.return_value = None
        cursor.fetchall.return_value = [{"id": 1}]  # projeto 2 não existe

        with pytest.raises(ReferenciaInvalidaError, match="2"):
            FuncionarioService.criar_funcionario("12345678900", DADOS)

    @patch(GET_CURSOR)
    def test_atualizar_inexistente_vira_not_found(self, mock_get_cursor: MagicMock) -> None:
        cursor_falso(mock_get_cursor).rowcount = 0

        with pytest.raises(NotFoundError):
            FuncionarioService.atualizar_funcionario("12345678900", DADOS)

    @patch(GET_CURSOR)
    def test_deletar_mantem_pessoa_que_tambem_e_educando(self, mock_get_cursor: MagicMock) -> None:
        cursor = cursor_falso(mock_get_cursor)
        cursor.rowcount = 1
        cursor.fetchone.return_value = {"tem_papel": True}

        FuncionarioService.deletar_funcionario("12345678900")

        sqls = _sqls(cursor)
        assert sqls[0].startswith("DELETE FROM funcionario")
        assert not any(s.startswith("DELETE FROM pessoa") for s in sqls)

    @patch(GET_CURSOR)
    def test_deletar_remove_pessoa_sem_outro_papel(self, mock_get_cursor: MagicMock) -> None:
        cursor = cursor_falso(mock_get_cursor)
        cursor.rowcount = 1
        cursor.fetchone.return_value = {"tem_papel": False}

        FuncionarioService.deletar_funcionario("12345678900")

        sqls = _sqls(cursor)
        assert any(s.startswith("DELETE FROM participacao_pessoa_atividade") for s in sqls)
        assert sqls[-1].startswith("DELETE FROM pessoa")

    @patch(GET_CURSOR)
    def test_buscar_inexistente_vira_not_found(self, mock_get_cursor: MagicMock) -> None:
        cursor_falso(mock_get_cursor).fetchone.return_value = None

        with pytest.raises(NotFoundError):
            FuncionarioService.buscar_funcionario_por_cpf("12345678900")

    @patch(GET_CURSOR)
    def test_listar(self, mock_get_cursor: MagicMock) -> None:
        linhas: list[dict[str, Any]] = [{"cpf": "1", "nome": "A"}, {"cpf": "2", "nome": "B"}]
        cursor_falso(mock_get_cursor).fetchall.return_value = linhas

        assert FuncionarioService.listar_funcionarios() == linhas
