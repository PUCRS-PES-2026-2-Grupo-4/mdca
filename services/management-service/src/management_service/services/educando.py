from typing import Any

from psycopg.errors import ForeignKeyViolation, UniqueViolation

from management_service.core.exceptions import ConflictError, NotFoundError
from management_service.core.logging import get_logger
from management_service.db.connection import get_cursor
from management_service.schemas.educando import RESPONSAVEL_COLUNAS
from management_service.services.pessoa import (
    PESSOA_SELECT,
    PROJETOS_DA_PESSOA,
    Cursor,
    adicionar_projetos,
    criar_ou_reaproveitar_pessoa,
    remover_pessoa_sem_papel,
    salvar_pessoa,
    substituir_projetos,
)

logger = get_logger(__name__)

EDUCANDO_COLUNAS = (
    "status",
    "data_ingresso",
    "observacoes",
    "situacao_socioeconomica",
    "num_pessoas_familia",
    "renda_familiar",
    "programa_transferencia",
    "tipo_moradia",
    "motivo_ingresso",
)

_RESPONSAVEIS_DO_EDUCANDO = f"""
    COALESCE((
        SELECT json_agg(json_build_object(
            'cpf', r.cpf,
            {", ".join(f"'{coluna}', r.{coluna}" for coluna in RESPONSAVEL_COLUNAS)},
            'vinculo', resp.vinculo
        ) ORDER BY r.nome)
        FROM responsabilidade resp
        JOIN responsavel r ON r.cpf = resp.responsavel_cpf
        WHERE resp.educando_cpf = e.cpf
    ), '[]'::json) AS responsaveis
"""

_SELECT = f"""
    SELECT {PESSOA_SELECT},
        {", ".join(f"e.{coluna}" for coluna in EDUCANDO_COLUNAS)},
        {_RESPONSAVEIS_DO_EDUCANDO},
        {PROJETOS_DA_PESSOA}
    FROM educando e
    JOIN pessoa p ON p.cpf = e.cpf
"""


def _dados_educando(cpf: str, dados: dict[str, Any]) -> dict[str, Any]:
    return {"cpf": cpf, **{coluna: dados.get(coluna) for coluna in EDUCANDO_COLUNAS}}


def _substituir_responsaveis(cur: Cursor, cpf: str, responsaveis: list[dict[str, Any]]) -> None:
    """Grava (upsert) cada responsável e deixa o educando vinculado exatamente a eles.
    Vínculos iguais ficam intactos; quem sai perde o vínculo, mas seu cadastro fica."""
    por_cpf = {responsavel["cpf"]: responsavel for responsavel in responsaveis}
    colunas = ("cpf", *RESPONSAVEL_COLUNAS)

    cur.execute(
        """
        DELETE FROM responsabilidade
        WHERE educando_cpf = %s AND NOT (responsavel_cpf = ANY(%s));
        """,
        (cpf, list(por_cpf)),
    )
    for responsavel in por_cpf.values():
        cur.execute(
            f"""
            INSERT INTO responsavel ({", ".join(colunas)})
            VALUES ({", ".join(f"%({coluna})s" for coluna in colunas)})
            ON CONFLICT (cpf) DO UPDATE SET
                {", ".join(f"{coluna} = EXCLUDED.{coluna}" for coluna in RESPONSAVEL_COLUNAS)};
            """,
            {coluna: responsavel.get(coluna) for coluna in colunas},
        )
        cur.execute(
            """
            INSERT INTO responsabilidade (educando_cpf, responsavel_cpf, vinculo) VALUES (%s, %s, %s)
            ON CONFLICT (educando_cpf, responsavel_cpf) DO UPDATE SET vinculo = EXCLUDED.vinculo
            WHERE responsabilidade.vinculo IS DISTINCT FROM EXCLUDED.vinculo;
            """,
            (cpf, responsavel["cpf"], responsavel.get("vinculo")),
        )


class EducandoService:
    @staticmethod
    def listar_educandos() -> list[dict]:
        with get_cursor(commit=False) as cur:
            cur.execute(_SELECT + " ORDER BY p.nome;")
            return [dict(linha) for linha in cur.fetchall()]

    @staticmethod
    def buscar_educando_por_cpf(cpf: str) -> dict:
        with get_cursor(commit=False) as cur:
            cur.execute(_SELECT + " WHERE e.cpf = %s;", (cpf,))
            linha = cur.fetchone()
        if not linha:
            raise NotFoundError("Educando", cpf)
        return dict(linha)

    @staticmethod
    def criar_educando(cpf: str, dados: dict[str, Any]) -> str:
        """Pessoa, educando, responsáveis e projetos numa transação.
        Se o CPF já é de alguém com outro papel e o nome bate, a pessoa é reaproveitada
        (veja `criar_ou_reaproveitar_pessoa`); nome diferente vira 409."""
        colunas = ("cpf", *EDUCANDO_COLUNAS)
        try:
            with get_cursor() as cur:
                cur.execute("SELECT 1 FROM educando WHERE cpf = %s;", (cpf,))
                if cur.fetchone():
                    raise ConflictError("Educando", cpf, "CPF já cadastrado como educando.")
                criar_ou_reaproveitar_pessoa(cur, cpf, dados, "Educando")
                cur.execute(
                    f"""
                    INSERT INTO educando ({", ".join(colunas)})
                    VALUES ({", ".join(f"%({coluna})s" for coluna in colunas)});
                    """,
                    _dados_educando(cpf, dados),
                )
                _substituir_responsaveis(cur, cpf, dados.get("responsaveis", []))
                adicionar_projetos(cur, cpf, dados.get("projeto_ids", []))
        except UniqueViolation as e:
            raise ConflictError("Educando", cpf, "CPF já cadastrado como educando.") from e
        logger.info("educando_criado", cpf=cpf)
        return cpf

    @staticmethod
    def atualizar_educando(cpf: str, dados: dict[str, Any]) -> None:
        """Substitui o item inteiro, inclusive as listas de responsáveis e projetos."""
        with get_cursor() as cur:
            cur.execute(
                f"""
                UPDATE educando SET {", ".join(f"{coluna} = %({coluna})s" for coluna in EDUCANDO_COLUNAS)}
                WHERE cpf = %(cpf)s;
                """,
                _dados_educando(cpf, dados),
            )
            if cur.rowcount == 0:
                raise NotFoundError("Educando", cpf)
            salvar_pessoa(cur, cpf, dados)
            _substituir_responsaveis(cur, cpf, dados.get("responsaveis", []))
            substituir_projetos(cur, cpf, dados.get("projeto_ids", []))
        logger.info("educando_atualizado", cpf=cpf)

    @staticmethod
    def deletar_educando(cpf: str) -> None:
        """Remove o papel e os vínculos com responsáveis. A pessoa só sai junto se não for também funcionário."""
        with get_cursor() as cur:
            cur.execute("DELETE FROM responsabilidade WHERE educando_cpf = %s;", (cpf,))
            cur.execute("DELETE FROM educando WHERE cpf = %s;", (cpf,))
            if cur.rowcount == 0:
                raise NotFoundError("Educando", cpf)
            remover_pessoa_sem_papel(cur, cpf)
        logger.info("educando_deletado", cpf=cpf)


class ResponsavelService:
    @staticmethod
    def criar_responsavel(dados: dict[str, Any]) -> str:
        colunas = ("cpf", *RESPONSAVEL_COLUNAS)
        try:
            with get_cursor() as cur:
                cur.execute(
                    f"""
                    INSERT INTO responsavel ({", ".join(colunas)})
                    VALUES ({", ".join(f"%({coluna})s" for coluna in colunas)});
                    """,
                    {coluna: dados.get(coluna) for coluna in colunas},
                )
        except UniqueViolation as e:
            raise ConflictError("Responsável", dados["cpf"]) from e
        logger.info("responsavel_criado", cpf=dados["cpf"])
        return str(dados["cpf"])

    @staticmethod
    def buscar_responsavel_por_cpf(cpf: str) -> dict:
        with get_cursor(commit=False) as cur:
            cur.execute("SELECT * FROM responsavel WHERE cpf = %s;", (cpf,))
            linha = cur.fetchone()
        if not linha:
            raise NotFoundError("Responsável", cpf)
        return dict(linha)

    @staticmethod
    def listar_responsaveis() -> list[dict]:
        with get_cursor(commit=False) as cur:
            cur.execute("SELECT * FROM responsavel ORDER BY nome;")
            return [dict(linha) for linha in cur.fetchall()]

    @staticmethod
    def atualizar_responsavel(cpf: str, dados: dict[str, Any]) -> None:
        """PATCH: só as colunas enviadas mudam."""
        campos = [coluna for coluna in RESPONSAVEL_COLUNAS if coluna in dados]
        if not campos:
            ResponsavelService.buscar_responsavel_por_cpf(cpf)
            return
        with get_cursor() as cur:
            cur.execute(
                f"UPDATE responsavel SET {', '.join(f'{c} = %({c})s' for c in campos)} WHERE cpf = %(cpf_alvo)s;",
                {**{c: dados[c] for c in campos}, "cpf_alvo": cpf},
            )
            if cur.rowcount == 0:
                raise NotFoundError("Responsável", cpf)
        logger.info("responsavel_atualizado", cpf=cpf)

    @staticmethod
    def deletar_responsavel(cpf: str) -> None:
        with get_cursor() as cur:
            cur.execute("DELETE FROM responsabilidade WHERE responsavel_cpf = %s;", (cpf,))
            cur.execute("DELETE FROM responsavel WHERE cpf = %s;", (cpf,))
            if cur.rowcount == 0:
                raise NotFoundError("Responsável", cpf)
        logger.info("responsavel_deletado", cpf=cpf)


class ResponsabilidadeService:
    _SELECT = """
        SELECT
            resp.educando_cpf,
            r.cpf AS responsavel_cpf,
            r.nome AS responsavel_nome,
            resp.vinculo,
            r.profissao,
            r.telefone_trabalho
        FROM responsabilidade resp
        INNER JOIN responsavel r ON resp.responsavel_cpf = r.cpf
    """

    @staticmethod
    def vincular_responsavel(educando_cpf: str, responsavel_cpf: str, vinculo: str) -> None:
        identificador = f"{educando_cpf} / {responsavel_cpf}"
        try:
            with get_cursor() as cur:
                cur.execute(
                    "INSERT INTO responsabilidade (educando_cpf, responsavel_cpf, vinculo) VALUES (%s, %s, %s);",
                    (educando_cpf, responsavel_cpf, vinculo),
                )
        except UniqueViolation as e:
            raise ConflictError("Responsabilidade", identificador, "Responsável já vinculado ao educando.") from e
        except ForeignKeyViolation as e:
            raise NotFoundError("Educando ou responsável", identificador) from e
        logger.info("responsabilidade_criada", educando_cpf=educando_cpf, responsavel_cpf=responsavel_cpf)

    @staticmethod
    def buscar_responsabilidade(educando_cpf: str, responsavel_cpf: str) -> dict:
        sql = ResponsabilidadeService._SELECT + " WHERE resp.educando_cpf = %s AND resp.responsavel_cpf = %s;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (educando_cpf, responsavel_cpf))
            linha = cur.fetchone()
        if not linha:
            raise NotFoundError("Responsabilidade", f"{educando_cpf} / {responsavel_cpf}")
        return dict(linha)

    @staticmethod
    def listar_responsaveis_do_educando(educando_cpf: str) -> list[dict]:
        sql = ResponsabilidadeService._SELECT + " WHERE resp.educando_cpf = %s;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (educando_cpf,))
            return [dict(linha) for linha in cur.fetchall()]

    @staticmethod
    def desvincular_responsavel(educando_cpf: str, responsavel_cpf: str) -> None:
        with get_cursor() as cur:
            cur.execute(
                "DELETE FROM responsabilidade WHERE educando_cpf = %s AND responsavel_cpf = %s;",
                (educando_cpf, responsavel_cpf),
            )
        logger.info("responsabilidade_removida", educando_cpf=educando_cpf, responsavel_cpf=responsavel_cpf)
