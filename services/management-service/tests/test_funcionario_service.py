from unittest.mock import MagicMock, patch

import pytest

from management_service.core.exceptions import ConflictError, NotFoundError
from management_service.services.funcionario import FuncionarioService


class TestFuncionarioService:
    @patch("management_service.services.funcionario.get_cursor")
    def test_criar_funcionario_success(
        self, mock_get_cursor: MagicMock, sample_pessoa_data: dict, sample_funcionario_data: dict
    ) -> None:
        mock_cursor = MagicMock()
        mock_get_cursor.return_value.__enter__.return_value = mock_cursor

        cpf = FuncionarioService.criar_funcionario(sample_pessoa_data, sample_funcionario_data)

        assert cpf == sample_pessoa_data["cpf"]
        assert mock_cursor.execute.call_count == 2
        _, params_funcionario = mock_cursor.execute.call_args_list[1].args
        assert params_funcionario["tipo"] == "clt"

    @patch("management_service.services.funcionario.get_cursor")
    def test_criar_funcionario_conflict(
        self, mock_get_cursor: MagicMock, sample_pessoa_data: dict, sample_funcionario_data: dict
    ) -> None:
        mock_cursor = MagicMock()
        mock_cursor.execute.side_effect = Exception("duplicate key value violates unique constraint")
        mock_get_cursor.return_value.__enter__.return_value = mock_cursor

        with pytest.raises(ConflictError):
            FuncionarioService.criar_funcionario(sample_pessoa_data, sample_funcionario_data)

    @patch("management_service.services.funcionario.get_cursor")
    def test_buscar_funcionario_por_cpf_found(self, mock_get_cursor: MagicMock) -> None:
        mock_cursor = MagicMock()
        mock_cursor.fetchone.return_value = {"cpf": "123.456.789-00", "nome": "João Silva"}
        mock_get_cursor.return_value.__enter__.return_value = mock_cursor

        result = FuncionarioService.buscar_funcionario_por_cpf("123.456.789-00")

        assert result["cpf"] == "123.456.789-00"
        assert result["nome"] == "João Silva"

    @patch("management_service.services.funcionario.get_cursor")
    def test_buscar_funcionario_por_cpf_not_found(self, mock_get_cursor: MagicMock) -> None:
        mock_cursor = MagicMock()
        mock_cursor.fetchone.return_value = None
        mock_get_cursor.return_value.__enter__.return_value = mock_cursor

        with pytest.raises(NotFoundError):
            FuncionarioService.buscar_funcionario_por_cpf("123.456.789-00")

    @patch("management_service.services.funcionario.get_cursor")
    def test_listar_funcionarios(self, mock_get_cursor: MagicMock) -> None:
        mock_cursor = MagicMock()
        mock_cursor.fetchall.return_value = [
            {"cpf": "123.456.789-00", "nome": "João Silva"},
            {"cpf": "987.654.321-00", "nome": "Maria Santos"},
        ]
        mock_get_cursor.return_value.__enter__.return_value = mock_cursor

        result = FuncionarioService.listar_funcionarios()

        assert len(result) == 2
        assert result[0]["nome"] == "João Silva"

    @patch("management_service.services.funcionario.get_cursor")
    def test_atualizar_funcionario_success(self, mock_get_cursor: MagicMock, sample_pessoa_data: dict) -> None:
        mock_cursor = MagicMock()
        mock_get_cursor.return_value.__enter__.return_value = mock_cursor

        with patch.object(FuncionarioService, "buscar_funcionario_por_cpf", return_value={"cpf": "123.456.789-00"}):
            result = FuncionarioService.atualizar_funcionario(
                "123.456.789-00",
                dados_pessoa={"nome": "João Silva Atualizado"}
            )

        assert result is True

    @patch("management_service.services.funcionario.get_cursor")
    def test_deletar_funcionario_success(self, mock_get_cursor: MagicMock) -> None:
        mock_cursor = MagicMock()
        mock_get_cursor.return_value.__enter__.return_value = mock_cursor

        with patch.object(FuncionarioService, "buscar_funcionario_por_cpf", return_value={"cpf": "123.456.789-00"}):
            result = FuncionarioService.deletar_funcionario("123.456.789-00")

        assert result is True
        assert mock_cursor.execute.call_count == 2
