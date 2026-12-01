"""Partes de `pessoa` comuns a educando e funcionário. Tudo roda no cursor (transação) de quem chama."""

from typing import Any

import psycopg

from management_service.core.exceptions import ConflictError, ReferenciaInvalidaError
from management_service.schemas.pessoa import PESSOA_COLUNAS

Cursor = psycopg.Cursor[dict[str, Any]]

# Campos de pessoa no SELECT (alias `p`).
PESSOA_SELECT = ", ".join(f"p.{coluna}" for coluna in ("cpf", *PESSOA_COLUNAS))

# Projetos da pessoa como lista JSON de {id, nome}.
PROJETOS_DA_PESSOA = """
    COALESCE((
        SELECT json_agg(json_build_object('id', pr.id, 'nome', pr.nome) ORDER BY pr.nome)
        FROM participacao_pessoa_projeto ppp
        JOIN projeto pr ON pr.id = ppp.projeto_id
        WHERE ppp.pessoa_cpf = p.cpf
    ), '[]'::json) AS projetos
"""


def salvar_pessoa(cur: Cursor, cpf: str, dados: dict[str, Any]) -> None:
    """Cria a pessoa ou, se o CPF já existe (ex.: com outro papel), atualiza os dados dela."""
    colunas = ("cpf", *PESSOA_COLUNAS)
    valores = {"cpf": cpf, **{coluna: dados.get(coluna) for coluna in PESSOA_COLUNAS}}
    cur.execute(
        f"""
        INSERT INTO pessoa ({", ".join(colunas)})
        VALUES ({", ".join(f"%({coluna})s" for coluna in colunas)})
        ON CONFLICT (cpf) DO UPDATE SET
            {", ".join(f"{coluna} = EXCLUDED.{coluna}" for coluna in PESSOA_COLUNAS)};
        """,
        valores,
    )


def _mesmo_nome(um: str | None, outro: str | None) -> bool:
    def normalizar(nome: str | None) -> str:
        return " ".join((nome or "").split()).casefold()

    return normalizar(um) == normalizar(outro)


def criar_ou_reaproveitar_pessoa(cur: Cursor, cpf: str, dados: dict[str, Any], recurso: str) -> None:
    """Pessoa para um papel novo (educando ou funcionário).

    CPF novo: cria a pessoa. CPF que já é de alguém com outro papel: só reaproveita se o nome
    bate, e aí completa os campos vazios sem apagar o que já estava preenchido. Nome diferente é
    quase sempre CPF digitado errado, e sobrescrever trocaria os dados da outra pessoa: vira 409.
    """
    cur.execute("SELECT nome FROM pessoa WHERE cpf = %s FOR UPDATE;", (cpf,))
    existente = cur.fetchone()
    if existente is None:
        salvar_pessoa(cur, cpf, dados)
        return
    if not _mesmo_nome(existente["nome"], dados.get("nome")):
        raise ConflictError(
            recurso, cpf, f"Este CPF já está cadastrado para {existente['nome']}. Confira o CPF digitado."
        )

    valores = {"cpf": cpf, **{coluna: dados.get(coluna) for coluna in PESSOA_COLUNAS}}
    cur.execute(
        f"""
        UPDATE pessoa SET {", ".join(f"{coluna} = COALESCE({coluna}, %({coluna})s)" for coluna in PESSOA_COLUNAS)}
        WHERE cpf = %(cpf)s;
        """,
        valores,
    )


def _validar_projetos(cur: Cursor, projeto_ids: list[int]) -> list[int]:
    """Ids sem repetição, em ordem. Projeto inexistente vira 422."""
    ids = sorted(set(projeto_ids))
    if ids:
        cur.execute("SELECT id FROM projeto WHERE id = ANY(%s);", (ids,))
        existentes = {linha["id"] for linha in cur.fetchall()}
        faltando = [str(projeto_id) for projeto_id in ids if projeto_id not in existentes]
        if faltando:
            raise ReferenciaInvalidaError("Projeto", ", ".join(faltando))
    return ids


def _vincular_projetos(cur: Cursor, cpf: str, ids: list[int]) -> None:
    for projeto_id in ids:
        cur.execute(
            """
            INSERT INTO participacao_pessoa_projeto (pessoa_cpf, projeto_id) VALUES (%s, %s)
            ON CONFLICT (pessoa_cpf, projeto_id) DO NOTHING;
            """,
            (cpf, projeto_id),
        )


def adicionar_projetos(cur: Cursor, cpf: str, projeto_ids: list[int]) -> None:
    """Ao criar um papel: soma os projetos aos que a pessoa já tem pelo outro papel, sem tirar nenhum."""
    _vincular_projetos(cur, cpf, _validar_projetos(cur, projeto_ids))


def substituir_projetos(cur: Cursor, cpf: str, projeto_ids: list[int]) -> None:
    """Substitui a lista preservando vínculos iguais. Projeto inexistente vira 422."""
    ids = _validar_projetos(cur, projeto_ids)

    cur.execute(
        """
        DELETE FROM participacao_pessoa_projeto
        WHERE pessoa_cpf = %s AND NOT (projeto_id = ANY(%s));
        """,
        (cpf, ids),
    )
    _vincular_projetos(cur, cpf, ids)


def remover_pessoa_sem_papel(cur: Cursor, cpf: str) -> None:
    """Depois de remover um papel: se a pessoa não tem outro, sai junto com as participações dela."""
    cur.execute(
        """
        SELECT EXISTS (SELECT 1 FROM educando WHERE cpf = %(cpf)s)
            OR EXISTS (SELECT 1 FROM funcionario WHERE cpf = %(cpf)s) AS tem_papel;
        """,
        {"cpf": cpf},
    )
    linha = cur.fetchone()
    if linha and linha["tem_papel"]:
        return

    cur.execute("DELETE FROM participacao_pessoa_projeto WHERE pessoa_cpf = %s;", (cpf,))
    cur.execute("DELETE FROM participacao_pessoa_atividade WHERE pessoa_cpf = %s;", (cpf,))
    cur.execute("DELETE FROM pessoa WHERE cpf = %s;", (cpf,))
