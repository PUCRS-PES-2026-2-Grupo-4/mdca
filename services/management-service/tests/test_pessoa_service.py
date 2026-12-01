"""Um CPF que já é de alguém com outro papel (educando ↔ funcionário).

Antes, cadastrar o segundo papel fazia upsert na pessoa: um CPF digitado errado trocava o nome e
os dados da outra pessoa, e os projetos dela eram substituídos.
"""

from typing import Any
from unittest.mock import MagicMock, patch

import pytest

from management_service.core.exceptions import ConflictError
from management_service.services.educando import EducandoService
from management_service.services.funcionario import FuncionarioService
from management_service.services.pessoa import criar_ou_reaproveitar_pessoa

CPF = "52998224725"


def _sqls(cursor: MagicMock) -> list[str]:
    return [" ".join(chamada.args[0].split()) for chamada in cursor.execute.call_args_list]


def _cursor(*linhas: dict[str, Any] | None) -> MagicMock:
    """Cursor falso: cada `fetchone` devolve a próxima linha (depois, `None`)."""
    cursor = MagicMock()
    fila = list(linhas)
    cursor.fetchone.side_effect = lambda: fila.pop(0) if fila else None
    cursor.fetchall.return_value = [{"id": 1}, {"id": 5}]
    return cursor


class TestCriarOuReaproveitarPessoa:
    def test_cpf_novo_cria_a_pessoa(self) -> None:
        cursor = _cursor(None)

        criar_ou_reaproveitar_pessoa(cursor, CPF, {"nome": "Joana Pereira"}, "Educando")

        assert any(s.startswith("INSERT INTO pessoa") for s in _sqls(cursor))

    def test_cpf_de_outra_pessoa_vira_conflito_sem_alterar_nada(self) -> None:
        cursor = _cursor({"nome": "Joana Pereira"})

        with pytest.raises(ConflictError, match="já está cadastrado para Joana Pereira"):
            criar_ou_reaproveitar_pessoa(cursor, CPF, {"nome": "Paulo Mendes"}, "Funcionário")

        assert not any(s.startswith(("INSERT INTO pessoa", "UPDATE pessoa")) for s in _sqls(cursor))

    def test_mesma_pessoa_so_completa_os_campos_vazios(self) -> None:
        cursor = _cursor({"nome": "Joana Pereira"})

        # Caixa e espaços diferentes ainda são a mesma pessoa.
        criar_ou_reaproveitar_pessoa(cursor, CPF, {"nome": "  joana   PEREIRA ", "email": "j@ex.com"}, "Funcionário")

        sqls = _sqls(cursor)
        assert not any(s.startswith("INSERT INTO pessoa") for s in sqls)
        update = next(s for s in sqls if s.startswith("UPDATE pessoa"))
        assert "nome = COALESCE(nome, %(nome)s)" in update
        assert "email = COALESCE(email, %(email)s)" in update


@patch("management_service.services.funcionario.get_cursor")
class TestFuncionarioComCpfDeEducando:
    DADOS = {"nome": "Paulo Mendes", "tipo": "voluntario", "projeto_ids": [5]}

    def test_cpf_de_educanda_com_outro_nome_vira_conflito(self, mock_get_cursor: MagicMock) -> None:
        # 1º fetchone: ainda não é funcionário. 2º: a pessoa do CPF é a Joana.
        cursor = _cursor(None, {"nome": "Joana Pereira"})
        mock_get_cursor.return_value.__enter__.return_value = cursor

        with pytest.raises(ConflictError, match="Joana Pereira"):
            FuncionarioService.criar_funcionario(CPF, self.DADOS)

        assert not any(s.startswith("INSERT INTO funcionario") for s in _sqls(cursor))

    def test_mesma_pessoa_ganha_o_papel_e_soma_os_projetos(self, mock_get_cursor: MagicMock) -> None:
        cursor = _cursor(None, {"nome": "Paulo Mendes"})
        mock_get_cursor.return_value.__enter__.return_value = cursor

        FuncionarioService.criar_funcionario(CPF, {**self.DADOS, "projeto_ids": [1, 5]})

        sqls = _sqls(cursor)
        assert any(s.startswith("INSERT INTO funcionario") for s in sqls)
        # Os projetos que a pessoa já tinha como educando ficam: nada é apagado.
        assert not any(s.startswith("DELETE FROM participacao_pessoa_projeto") for s in sqls)
        vinculos = [c.args[1] for c in cursor.execute.call_args_list if "INSERT INTO participacao_pessoa_projeto" in c.args[0]]
        assert vinculos == [(CPF, 1), (CPF, 5)]


@patch("management_service.services.educando.get_cursor")
class TestEducandoComCpfDeFuncionario:
    def test_cpf_de_funcionario_com_outro_nome_vira_conflito(self, mock_get_cursor: MagicMock) -> None:
        cursor = _cursor(None, {"nome": "Paulo Mendes"})
        mock_get_cursor.return_value.__enter__.return_value = cursor

        with pytest.raises(ConflictError, match="Paulo Mendes"):
            EducandoService.criar_educando(CPF, {"nome": "Joana Pereira", "projeto_ids": [5]})

        assert not any(s.startswith("INSERT INTO educando") for s in _sqls(cursor))
