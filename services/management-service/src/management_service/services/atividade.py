from typing import Any

from psycopg.errors import ForeignKeyViolation, UniqueViolation

from management_service.core.exceptions import (
    ConflictError,
    NotFoundError,
    ParticipacaoNaoPermitidaError,
    ReferenciaInvalidaError,
)
from management_service.core.logging import get_logger
from management_service.db.connection import get_cursor

logger = get_logger(__name__)

_SELECT = """
    SELECT
        a.id, a.titulo, a.data_hora, a.projeto_id,
        pr.nome AS projeto_nome,
        (SELECT COUNT(*) FROM participacao_pessoa_atividade ppa
            WHERE ppa.atividade_id = a.id) AS total_participantes,
        (SELECT COUNT(*) FROM participacao_pessoa_atividade ppa
            WHERE ppa.atividade_id = a.id AND ppa.presenca) AS total_presentes
    FROM atividade a
    LEFT JOIN projeto pr ON pr.id = a.projeto_id
"""


def _dados_atividade(dados: dict[str, Any]) -> dict[str, Any]:
    return {"titulo": dados["titulo"], "data_hora": dados["data_hora"], "projeto_id": dados.get("projeto_id")}


class AtividadeService:
    @staticmethod
    def listar_atividades() -> list[dict]:
        with get_cursor(commit=False) as cur:
            cur.execute(_SELECT + " ORDER BY a.data_hora DESC, a.id DESC;")
            return [dict(linha) for linha in cur.fetchall()]

    @staticmethod
    def buscar_atividade_por_id(atividade_id: int) -> dict:
        with get_cursor(commit=False) as cur:
            cur.execute(_SELECT + " WHERE a.id = %s;", (atividade_id,))
            linha = cur.fetchone()
        if not linha:
            raise NotFoundError("Atividade", str(atividade_id))
        return dict(linha)

    @staticmethod
    def criar_atividade(dados: dict[str, Any]) -> int:
        try:
            with get_cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO atividade (titulo, data_hora, projeto_id)
                    VALUES (%(titulo)s, %(data_hora)s, %(projeto_id)s)
                    RETURNING id;
                    """,
                    _dados_atividade(dados),
                )
                linha = cur.fetchone()
        except ForeignKeyViolation as e:
            raise ReferenciaInvalidaError("Projeto", str(dados.get("projeto_id"))) from e
        assert linha is not None
        atividade_id = int(linha["id"])
        logger.info("atividade_criada", atividade_id=atividade_id)
        return atividade_id

    @staticmethod
    def atualizar_atividade(atividade_id: int, dados: dict[str, Any]) -> None:
        """Substitui o item inteiro: `projetoId` omitido ou null deixa a atividade avulsa."""
        try:
            with get_cursor() as cur:
                cur.execute(
                    """
                    UPDATE atividade
                    SET titulo = %(titulo)s, data_hora = %(data_hora)s, projeto_id = %(projeto_id)s
                    WHERE id = %(id)s;
                    """,
                    {**_dados_atividade(dados), "id": atividade_id},
                )
                if cur.rowcount == 0:
                    raise NotFoundError("Atividade", str(atividade_id))
        except ForeignKeyViolation as e:
            raise ReferenciaInvalidaError("Projeto", str(dados.get("projeto_id"))) from e
        logger.info("atividade_atualizada", atividade_id=atividade_id)

    @staticmethod
    def deletar_atividade(atividade_id: int) -> None:
        with get_cursor() as cur:
            cur.execute("DELETE FROM participacao_pessoa_atividade WHERE atividade_id = %s;", (atividade_id,))
            cur.execute("DELETE FROM atividade WHERE id = %s;", (atividade_id,))
            if cur.rowcount == 0:
                raise NotFoundError("Atividade", str(atividade_id))
        logger.info("atividade_deletada", atividade_id=atividade_id)


class ParticipacaoPessoaAtividadeService:
    _SELECT = """
        SELECT
            ppa.atividade_id,
            a.titulo AS atividade_titulo,
            p.cpf AS pessoa_cpf,
            p.nome AS pessoa_nome,
            ppa.presenca
        FROM participacao_pessoa_atividade ppa
        INNER JOIN atividade a ON ppa.atividade_id = a.id
        INNER JOIN pessoa p ON ppa.pessoa_cpf = p.cpf
    """

    # Quem pode entrar: só educandos e, se a atividade tem projeto, só os desse projeto.
    # Vale na inscrição; trocar o projeto depois não mexe em quem já participa.
    _PODE_PARTICIPAR = """
        SELECT
            a.projeto_id,
            EXISTS (SELECT 1 FROM educando e WHERE e.cpf = %(cpf)s) AS educando,
            a.projeto_id IS NULL OR EXISTS (
                SELECT 1 FROM participacao_pessoa_projeto pp
                WHERE pp.pessoa_cpf = %(cpf)s AND pp.projeto_id = a.projeto_id
            ) AS no_projeto
        FROM atividade a
        WHERE a.id = %(atividade_id)s;
    """

    @staticmethod
    def registrar_participante_atividade(pessoa_cpf: str, atividade_id: int, presenca: bool = False) -> None:
        identificador = f"{pessoa_cpf} / atividade {atividade_id}"
        try:
            with get_cursor() as cur:
                cur.execute(
                    ParticipacaoPessoaAtividadeService._PODE_PARTICIPAR,
                    {"cpf": pessoa_cpf, "atividade_id": atividade_id},
                )
                regra = cur.fetchone()
                if not regra:
                    raise NotFoundError("Atividade", str(atividade_id))
                if not regra["educando"]:
                    raise ParticipacaoNaoPermitidaError(f"Só educandos participam de atividades: {pessoa_cpf}")
                if not regra["no_projeto"]:
                    raise ParticipacaoNaoPermitidaError(
                        f"Educando {pessoa_cpf} não participa do projeto {regra['projeto_id']} da atividade."
                    )
                cur.execute(
                    "INSERT INTO participacao_pessoa_atividade (pessoa_cpf, atividade_id, presenca) VALUES (%s, %s, %s);",
                    (pessoa_cpf, atividade_id, presenca),
                )
        except UniqueViolation as e:
            raise ConflictError("Participação em atividade", identificador, "Pessoa já registrada na atividade.") from e
        except ForeignKeyViolation as e:
            raise NotFoundError("Pessoa ou atividade", identificador) from e
        logger.info("participante_registrado_atividade", pessoa_cpf=pessoa_cpf, atividade_id=atividade_id)

    @staticmethod
    def buscar_participacao(pessoa_cpf: str, atividade_id: int) -> dict:
        sql = ParticipacaoPessoaAtividadeService._SELECT + " WHERE ppa.pessoa_cpf = %s AND ppa.atividade_id = %s;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (pessoa_cpf, atividade_id))
            linha = cur.fetchone()
        if not linha:
            raise NotFoundError("Participação em atividade", f"{pessoa_cpf} / atividade {atividade_id}")
        return dict(linha)

    @staticmethod
    def marcar_presenca_atividade(pessoa_cpf: str, atividade_id: int, presenca: bool) -> None:
        with get_cursor() as cur:
            cur.execute(
                "UPDATE participacao_pessoa_atividade SET presenca = %s WHERE pessoa_cpf = %s AND atividade_id = %s;",
                (presenca, pessoa_cpf, atividade_id),
            )
            atualizadas = cur.rowcount
        if atualizadas == 0:
            raise NotFoundError("Participação em atividade", f"{pessoa_cpf} / atividade {atividade_id}")
        logger.info("presenca_atualizada_atividade", pessoa_cpf=pessoa_cpf, atividade_id=atividade_id, presenca=presenca)

    @staticmethod
    def listar_participantes_atividade(atividade_id: int) -> list[dict]:
        sql = ParticipacaoPessoaAtividadeService._SELECT + " WHERE ppa.atividade_id = %s ORDER BY p.nome ASC;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (atividade_id,))
            return [dict(linha) for linha in cur.fetchall()]

    @staticmethod
    def remover_participante_atividade(pessoa_cpf: str, atividade_id: int) -> None:
        with get_cursor() as cur:
            cur.execute(
                "DELETE FROM participacao_pessoa_atividade WHERE pessoa_cpf = %s AND atividade_id = %s;",
                (pessoa_cpf, atividade_id),
            )
        logger.info("participante_removido_atividade", pessoa_cpf=pessoa_cpf, atividade_id=atividade_id)
