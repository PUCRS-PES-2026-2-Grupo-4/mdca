"""Proteções das substituições de listas contra exclusões/criações sem mudança real."""

from typing import Any
from unittest.mock import MagicMock

import pytest

from management_service.core.exceptions import ReferenciaInvalidaError
from management_service.services.educando import _substituir_responsaveis
from management_service.services.pessoa import substituir_projetos

CPF = "00123456789"


def commands(cursor: MagicMock) -> list[tuple[str, Any]]:
    return [(" ".join(call.args[0].split()), call.args[1]) for call in cursor.execute.call_args_list]


def test_projeto_inexistente_nao_remove_participacoes_anteriores() -> None:
    cursor = MagicMock()
    cursor.fetchall.return_value = [{"id": 1}]

    with pytest.raises(ReferenciaInvalidaError, match="2"):
        substituir_projetos(cursor, CPF, [2, 1, 2])

    sqls = commands(cursor)
    assert len(sqls) == 1
    assert sqls[0][0].startswith("SELECT id FROM projeto")
    assert sqls[0][1] == ([1, 2],)


def test_projetos_preserva_participacoes_informadas_e_deduplica_a_lista() -> None:
    cursor = MagicMock()
    cursor.fetchall.return_value = [{"id": 1}, {"id": 3}]

    substituir_projetos(cursor, CPF, [3, 1, 3])

    sqls = commands(cursor)
    deletions = [(sql, params) for sql, params in sqls if sql.startswith("DELETE")]
    assert len(deletions) == 1
    sql, params = deletions[0]
    assert "WHERE pessoa_cpf = %s AND NOT (projeto_id = ANY(%s))" in sql
    assert params == (CPF, [1, 3])
    inserts = [(sql, params) for sql, params in sqls if sql.startswith("INSERT")]
    assert [params for _, params in inserts] == [(CPF, 1), (CPF, 3)]
    assert all("ON CONFLICT (pessoa_cpf, projeto_id) DO NOTHING" in sql for sql, _ in inserts)


def test_projetos_lista_vazia_remove_so_as_participacoes_da_pessoa() -> None:
    cursor = MagicMock()

    substituir_projetos(cursor, CPF, [])

    [(sql, params)] = commands(cursor)
    assert sql.startswith("DELETE FROM participacao_pessoa_projeto")
    assert "WHERE pessoa_cpf = %s" in sql
    assert params == (CPF, [])
    cursor.fetchall.assert_not_called()


@pytest.mark.parametrize("vinculo", ["Mãe", "Responsável legal", None])
def test_responsabilidade_so_atualiza_vinculo_quando_muda_inclusive_nulos(vinculo: str | None) -> None:
    cursor = MagicMock()
    responsavel = {"cpf": "00987654321", "nome": "Ana", "vinculo": vinculo}

    _substituir_responsaveis(cursor, CPF, [responsavel])

    sqls = commands(cursor)
    [(deletion, params)] = [(sql, params) for sql, params in sqls if sql.startswith("DELETE")]
    assert "WHERE educando_cpf = %s AND NOT (responsavel_cpf = ANY(%s))" in deletion
    assert params == (CPF, ["00987654321"])
    [(upsert, params)] = [(sql, params) for sql, params in sqls if sql.startswith("INSERT INTO responsabilidade ")]
    assert "ON CONFLICT (educando_cpf, responsavel_cpf) DO UPDATE SET vinculo = EXCLUDED.vinculo" in upsert
    assert "WHERE responsabilidade.vinculo IS DISTINCT FROM EXCLUDED.vinculo" in upsert
    assert params == (CPF, "00987654321", vinculo)


def test_responsaveis_substitui_lista_e_usa_ultima_ocorrencia_do_cpf() -> None:
    cursor = MagicMock()

    _substituir_responsaveis(cursor, CPF, [
        {"cpf": "00987654321", "nome": "Ana", "vinculo": "Mãe"},
        {"cpf": "12345678901", "nome": "Luís", "vinculo": "Pai"},
        {"cpf": "00987654321", "nome": "Ana Maria", "vinculo": "Responsável legal"},
    ])

    sqls = commands(cursor)
    deletions = [(sql, params) for sql, params in sqls if sql.startswith("DELETE")]
    assert len(deletions) == 1
    assert deletions[0][0].startswith("DELETE FROM responsabilidade ")
    assert deletions[0][1] == (CPF, ["00987654321", "12345678901"])
    guardians = [params for sql, params in sqls if sql.startswith("INSERT INTO responsavel ")]
    assert [(p["cpf"], p["nome"]) for p in guardians] == [("00987654321", "Ana Maria"), ("12345678901", "Luís")]
    relationships = [params for sql, params in sqls if sql.startswith("INSERT INTO responsabilidade ")]
    assert relationships == [(CPF, "00987654321", "Responsável legal"), (CPF, "12345678901", "Pai")]


def test_responsaveis_lista_vazia_remove_vinculos_sem_apagar_cadastros() -> None:
    cursor = MagicMock()

    _substituir_responsaveis(cursor, CPF, [])

    [(sql, params)] = commands(cursor)
    assert sql.startswith("DELETE FROM responsabilidade ")
    assert "WHERE educando_cpf = %s" in sql
    assert params == (CPF, [])
