
from psycopg.errors import ForeignKeyViolation, UniqueViolation

from management_service.core.exceptions import ConflictError, DatabaseError, NotFoundError
from management_service.core.logging import get_logger
from management_service.db.connection import get_cursor

logger = get_logger(__name__)


class AtividadeService:
    @staticmethod
    def criar_atividade(titulo: str, data_hora: str, projeto_id: int) -> int:
        sql = """
            INSERT INTO atividade (titulo, data_hora, projeto_id)
            VALUES (%s, %s, %s)
            RETURNING id;
        """
        try:
            with get_cursor() as cur:
                cur.execute(sql, (titulo, data_hora, projeto_id))
                row = cur.fetchone()
            assert row is not None
            atividade_id = int(row["id"])
            logger.info("atividade_criada", atividade_id=atividade_id)
            return atividade_id
        except Exception as e:
            logger.error("erro_criar_atividade", titulo=titulo, error=str(e))
            if "duplicate key" in str(e).lower():
                raise ConflictError("Atividade", titulo) from e
            raise DatabaseError("Erro ao criar atividade", e) from e

    @staticmethod
    def buscar_atividade_por_id(atividade_id: int) -> dict:
        sql = """
            SELECT
                a.id AS atividade_id,
                a.titulo,
                a.data_hora,
                p.id AS projeto_id,
                p.nome AS projeto_nome
            FROM atividade a
            INNER JOIN projeto p ON a.projeto_id = p.id
            WHERE a.id = %s;
        """
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (atividade_id,))
            res = cur.fetchone()

        if not res:
            raise NotFoundError("Atividade", str(atividade_id))

        return dict(res)

    @staticmethod
    def listar_atividades_por_projeto(projeto_id: int) -> list[dict]:
        sql = """
            SELECT id, titulo, data_hora
            FROM atividade
            WHERE projeto_id = %s
            ORDER BY data_hora ASC;
        """
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (projeto_id,))
            res = cur.fetchall()
        return [dict(r) for r in res]

    @staticmethod
    def atualizar_atividade(
        atividade_id: int,
        titulo: str | None = None,
        data_hora: str | None = None,
        projeto_id: int | None = None
    ) -> bool:
        AtividadeService.buscar_atividade_por_id(atividade_id)

        dados: dict[str, object] = {}
        if titulo is not None:
            dados["titulo"] = titulo
        if data_hora is not None:
            dados["data_hora"] = data_hora
        if projeto_id is not None:
            dados["projeto_id"] = projeto_id

        if not dados:
            return False

        campos = [f"{k} = %({k})s" for k in dados]
        sql = f"UPDATE atividade SET {', '.join(campos)} WHERE id = %(id_target)s;"
        try:
            with get_cursor() as cur:
                cur.execute(sql, {**dados, "id_target": atividade_id})
            logger.info("atividade_atualizada", atividade_id=atividade_id)
            return True
        except Exception as e:
            logger.error("erro_atualizar_atividade", atividade_id=atividade_id, error=str(e))
            raise DatabaseError("Erro ao atualizar atividade", e) from e

    @staticmethod
    def deletar_atividade(atividade_id: int) -> bool:
        AtividadeService.buscar_atividade_por_id(atividade_id)

        try:
            with get_cursor() as cur:
                cur.execute("DELETE FROM participacao_pessoa_atividade WHERE atividade_id = %s;", (atividade_id,))
                cur.execute("DELETE FROM atividade WHERE id = %s;", (atividade_id,))
            logger.info("atividade_deletada", atividade_id=atividade_id)
            return True
        except Exception as e:
            logger.error("erro_deletar_atividade", atividade_id=atividade_id, error=str(e))
            raise DatabaseError("Erro ao deletar atividade", e) from e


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

    @staticmethod
    def registrar_participante_atividade(pessoa_cpf: str, atividade_id: int, presenca: bool = False) -> bool:
        sql = """
            INSERT INTO participacao_pessoa_atividade (pessoa_cpf, atividade_id, presenca)
            VALUES (%s, %s, %s);
        """
        identificador = f"{pessoa_cpf} / atividade {atividade_id}"
        try:
            with get_cursor() as cur:
                cur.execute(sql, (pessoa_cpf, atividade_id, presenca))
            logger.info("participante_registrado_atividade", pessoa_cpf=pessoa_cpf, atividade_id=atividade_id)
            return True
        except UniqueViolation as e:
            raise ConflictError("Participação em atividade", identificador, "Pessoa já registrada na atividade.") from e
        except ForeignKeyViolation as e:
            raise NotFoundError("Pessoa ou atividade", identificador) from e
        except Exception as e:
            logger.error("erro_registrar_participante_atividade", pessoa_cpf=pessoa_cpf, atividade_id=atividade_id, error=str(e))
            raise DatabaseError("Erro ao registrar participante na atividade", e) from e

    @staticmethod
    def buscar_participacao(pessoa_cpf: str, atividade_id: int) -> dict:
        sql = ParticipacaoPessoaAtividadeService._SELECT + " WHERE ppa.pessoa_cpf = %s AND ppa.atividade_id = %s;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (pessoa_cpf, atividade_id))
            res = cur.fetchone()

        if not res:
            raise NotFoundError("Participação em atividade", f"{pessoa_cpf} / atividade {atividade_id}")

        return dict(res)

    @staticmethod
    def marcar_presenca_atividade(pessoa_cpf: str, atividade_id: int, presenca: bool = True) -> bool:
        sql = """
            UPDATE participacao_pessoa_atividade
            SET presenca = %s
            WHERE pessoa_cpf = %s AND atividade_id = %s;
        """
        with get_cursor() as cur:
            cur.execute(sql, (presenca, pessoa_cpf, atividade_id))
            atualizadas = cur.rowcount

        if atualizadas == 0:
            raise NotFoundError("Participação em atividade", f"{pessoa_cpf} / atividade {atividade_id}")

        logger.info("presenca_atualizada_atividade", pessoa_cpf=pessoa_cpf, atividade_id=atividade_id, presenca=presenca)
        return True

    @staticmethod
    def listar_participantes_atividade(atividade_id: int) -> list[dict]:
        sql = ParticipacaoPessoaAtividadeService._SELECT + " WHERE ppa.atividade_id = %s ORDER BY p.nome ASC;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (atividade_id,))
            res = cur.fetchall()
        return [dict(r) for r in res]

    @staticmethod
    def remover_participante_atividade(pessoa_cpf: str, atividade_id: int) -> bool:
        sql = "DELETE FROM participacao_pessoa_atividade WHERE pessoa_cpf = %s AND atividade_id = %s;"
        with get_cursor() as cur:
            cur.execute(sql, (pessoa_cpf, atividade_id))
        logger.info("participante_removido_atividade", pessoa_cpf=pessoa_cpf, atividade_id=atividade_id)
        return True
