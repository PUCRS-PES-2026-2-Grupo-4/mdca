
from psycopg.errors import ForeignKeyViolation, UniqueViolation

from management_service.core.exceptions import ConflictError, DatabaseError, NotFoundError
from management_service.core.logging import get_logger
from management_service.db.connection import get_cursor

from management_service.core.filters import check_if_matches_filter

logger = get_logger(__name__)


class FinanciadorService:
    @staticmethod
    def criar_financiador(dados_financiador: dict) -> str:
        sql = """
            INSERT INTO financiador (
                cnpj, representante, telefone, nome,
                endereco_cep, endereco_bairro, endereco_numero
            ) VALUES (
                %(cnpj)s, %(representante)s, %(telefone)s, %(nome)s,
                %(endereco_cep)s, %(endereco_bairro)s, %(endereco_numero)s
            );
        """
        try:
            with get_cursor() as cur:
                cur.execute(sql, dados_financiador)
            logger.info("financiador_criado", cnpj=dados_financiador["cnpj"])
            return str(dados_financiador["cnpj"])
        except Exception as e:
            logger.error("erro_criar_financiador", cnpj=dados_financiador.get("cnpj"), error=str(e))
            if "duplicate key" in str(e).lower():
                raise ConflictError("Financiador", str(dados_financiador.get("cnpj", ""))) from e
            raise DatabaseError("Erro ao criar financiador", e) from e

    @staticmethod
    def buscar_financiador_por_cnpj(cnpj: str) -> dict:
        sql = "SELECT * FROM financiador WHERE cnpj = %s;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (cnpj,))
            res = cur.fetchone()

        if not res:
            raise NotFoundError("Financiador", cnpj)

        return dict(res)

    @staticmethod
    def listar_financiadores() -> list[dict]:
        sql = "SELECT cnpj, nome, representante, telefone FROM financiador ORDER BY nome ASC;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql)
            res = cur.fetchall()
        return [dict(r) for r in res]

    @staticmethod
    def atualizar_financiador(cnpj: str, dados_financiador: dict) -> bool:
        FinanciadorService.buscar_financiador_por_cnpj(cnpj)

        campos = [f"{k} = %({k})s" for k in dados_financiador]
        if not campos:
            return False

        sql = f"UPDATE financiador SET {', '.join(campos)} WHERE cnpj = %(cnpj_target)s;"
        try:
            with get_cursor() as cur:
                cur.execute(sql, {**dados_financiador, "cnpj_target": cnpj})
            logger.info("financiador_atualizado", cnpj=cnpj)
            return True
        except Exception as e:
            logger.error("erro_atualizar_financiador", cnpj=cnpj, error=str(e))
            raise DatabaseError("Erro ao atualizar financiador", e) from e

    @staticmethod
    def deletar_financiador(cnpj: str) -> bool:
        FinanciadorService.buscar_financiador_por_cnpj(cnpj)

        sql = "DELETE FROM financiador WHERE cnpj = %s;"
        try:
            with get_cursor() as cur:
                cur.execute(sql, (cnpj,))
            logger.info("financiador_deletado", cnpj=cnpj)
            return True
        except Exception as e:
            logger.error("erro_deletar_financiador", cnpj=cnpj, error=str(e))
            raise DatabaseError("Erro ao deletar financiador", e) from e


class ProjetoService:
    @staticmethod
    def criar_projeto(
        nome: str, data_inicio: str, data_fim: str | None,
        tipo: str | None, financiador_cnpj: str | None = None
    ) -> int:
        sql = """
            INSERT INTO projeto (
                nome, data_inicio, data_fim, tipo, financiador_cnpj
            ) VALUES (
                %s, %s, %s, %s, %s
            )
            RETURNING id;
        """
        try:
            with get_cursor() as cur:
                cur.execute(sql, (nome, data_inicio, data_fim, tipo, financiador_cnpj))
                row = cur.fetchone()
            assert row is not None
            projeto_id = int(row["id"])
            logger.info("projeto_criado", projeto_id=projeto_id)
            return projeto_id
        except Exception as e:
            logger.error("erro_criar_projeto", nome=nome, error=str(e))
            if "duplicate key" in str(e).lower():
                raise ConflictError("Projeto", nome) from e
            raise DatabaseError("Erro ao criar projeto", e) from e

    @staticmethod
    def buscar_projeto_por_id(projeto_id: int) -> dict:
        sql = """
            SELECT
                p.id, p.nome, p.tipo, p.data_inicio, p.data_fim, p.total_participantes,
                f.cnpj AS financiador_cnpj
            FROM projeto p
            LEFT JOIN financiador f ON p.financiador_cnpj = f.cnpj
            WHERE p.id = %s;
        """
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (projeto_id,))
            res = cur.fetchone()

        if not res:
            raise NotFoundError("Projeto", str(projeto_id))

        return dict(res)

    @staticmethod
    def listar_projetos(filtros: dict = {}) -> list[dict]:
        # sql = """
        #     SELECT
        #         p.id, p.nome, p.tipo, p.data_inicio, p.data_fim, p.total_participantes,
        #         f.nome AS financiador_nome
        #     FROM projeto p
        #     LEFT JOIN financiador f ON p.financiador_cnpj = f.cnpj
        #     ORDER BY p.data_inicio DESC;
        # """
        sql = """
            SELECT
                p.id, p.nome, p.tipo, p.data_inicio, p.data_fim, p.total_participantes,
                f.cnpj AS financiador_cnpj
            FROM projeto p
            LEFT JOIN financiador f ON p.financiador_cnpj = f.cnpj
            ORDER BY p.data_inicio DESC;
        """
        with get_cursor(commit=False) as cur:
            cur.execute(sql)
            res = cur.fetchall()
        return [dict(r) for r in res if check_if_matches_filter(r, filtros)]

    @staticmethod
    def atualizar_projeto(projeto_id: int, dados_projeto: dict) -> bool:
        ProjetoService.buscar_projeto_por_id(projeto_id)

        campos = [f"{k} = %({k})s" for k in dados_projeto]
        if not campos:
            return False

        sql = f"UPDATE projeto SET {', '.join(campos)} WHERE id = %(id_target)s;"
        try:
            with get_cursor() as cur:
                cur.execute(sql, {**dados_projeto, "id_target": projeto_id})
            logger.info("projeto_atualizado", projeto_id=projeto_id)
            return True
        except Exception as e:
            logger.error("erro_atualizar_projeto", projeto_id=projeto_id, error=str(e))
            raise DatabaseError("Erro ao atualizar projeto", e) from e

    @staticmethod
    def deletar_projeto(projeto_id: int) -> bool:
        ProjetoService.buscar_projeto_por_id(projeto_id)

        try:
            with get_cursor() as cur:
                cur.execute("DELETE FROM participacao_pessoa_projeto WHERE projeto_id = %s;", (projeto_id,))
                cur.execute("""
                    DELETE FROM participacao_pessoa_atividade
                    WHERE atividade_id IN (SELECT id FROM atividade WHERE projeto_id = %s);
                """, (projeto_id,))
                cur.execute("DELETE FROM atividade WHERE projeto_id = %s;", (projeto_id,))
                cur.execute("DELETE FROM projeto WHERE id = %s;", (projeto_id,))
            logger.info("projeto_deletado", projeto_id=projeto_id)
            return True
        except Exception as e:
            logger.error("erro_deletar_projeto", projeto_id=projeto_id, error=str(e))
            raise DatabaseError("Erro ao deletar projeto", e) from e


class ParticipacaoPessoaProjetoService:
    _SELECT = """
        SELECT
            ppp.projeto_id,
            p.cpf,
            p.nome,
            p.email,
            p.celular
        FROM participacao_pessoa_projeto ppp
        INNER JOIN pessoa p ON ppp.pessoa_cpf = p.cpf
    """

    @staticmethod
    def vincular_pessoa_projeto(pessoa_cpf: str, projeto_id: int) -> bool:
        sql = "INSERT INTO participacao_pessoa_projeto (pessoa_cpf, projeto_id) VALUES (%s, %s);"
        identificador = f"{pessoa_cpf} / projeto {projeto_id}"
        try:
            with get_cursor() as cur:
                cur.execute(sql, (pessoa_cpf, projeto_id))
            logger.info("pessoa_vinculada_projeto", pessoa_cpf=pessoa_cpf, projeto_id=projeto_id)
            return True
        except UniqueViolation as e:
            raise ConflictError("Participação em projeto", identificador, "Pessoa já vinculada ao projeto.") from e
        except ForeignKeyViolation as e:
            raise NotFoundError("Pessoa ou projeto", identificador) from e
        except Exception as e:
            logger.error("erro_vincular_pessoa_projeto", pessoa_cpf=pessoa_cpf, projeto_id=projeto_id, error=str(e))
            raise DatabaseError("Erro ao vincular pessoa ao projeto", e) from e

    @staticmethod
    def buscar_participacao(pessoa_cpf: str, projeto_id: int) -> dict:
        sql = ParticipacaoPessoaProjetoService._SELECT + " WHERE ppp.pessoa_cpf = %s AND ppp.projeto_id = %s;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (pessoa_cpf, projeto_id))
            res = cur.fetchone()

        if not res:
            raise NotFoundError("Participação em projeto", f"{pessoa_cpf} / projeto {projeto_id}")

        return dict(res)

    @staticmethod
    def listar_pessoas_do_projeto(projeto_id: int) -> list[dict]:
        sql = ParticipacaoPessoaProjetoService._SELECT + " WHERE ppp.projeto_id = %s ORDER BY p.nome ASC;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (projeto_id,))
            res = cur.fetchall()
        return [dict(r) for r in res]

    @staticmethod
    def desvincular_pessoa_projeto(pessoa_cpf: str, projeto_id: int) -> bool:
        sql = "DELETE FROM participacao_pessoa_projeto WHERE pessoa_cpf = %s AND projeto_id = %s;"
        with get_cursor() as cur:
            cur.execute(sql, (pessoa_cpf, projeto_id))
        logger.info("pessoa_desvinculada_projeto", pessoa_cpf=pessoa_cpf, projeto_id=projeto_id)
        return True
