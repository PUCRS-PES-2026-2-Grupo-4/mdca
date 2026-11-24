"""Partes de `pessoa` comuns a educando e funcionário. Tudo roda no cursor (transação) de quem chama."""

from typing import Any

import psycopg

from management_service.core.exceptions import ReferenciaInvalidaError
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


def substituir_projetos(cur: Cursor, cpf: str, projeto_ids: list[int]) -> None:
    """Substitui a lista preservando vínculos iguais. Projeto inexistente vira 422."""
    ids = sorted(set(projeto_ids))
    if ids:
        cur.execute("SELECT id FROM projeto WHERE id = ANY(%s);", (ids,))
        existentes = {linha["id"] for linha in cur.fetchall()}
        faltando = [str(projeto_id) for projeto_id in ids if projeto_id not in existentes]
        if faltando:
            raise ReferenciaInvalidaError("Projeto", ", ".join(faltando))

    cur.execute(
        """
        DELETE FROM participacao_pessoa_projeto
        WHERE pessoa_cpf = %s AND NOT (projeto_id = ANY(%s));
        """,
        (cpf, ids),
    )
    for projeto_id in ids:
        cur.execute(
            """
            INSERT INTO participacao_pessoa_projeto (pessoa_cpf, projeto_id) VALUES (%s, %s)
            ON CONFLICT (pessoa_cpf, projeto_id) DO NOTHING;
            """,
            (cpf, projeto_id),
        )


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
