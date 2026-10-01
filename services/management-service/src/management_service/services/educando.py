
from psycopg.errors import ForeignKeyViolation, UniqueViolation

from management_service.core.exceptions import ConflictError, DatabaseError, NotFoundError
from management_service.core.logging import get_logger
from management_service.db.connection import get_cursor

logger = get_logger(__name__)


class EducandoService:
    @staticmethod
    def criar_educando(dados_pessoa: dict, dados_educando: dict) -> str:
        cpf = dados_pessoa["cpf"]

        sql_pessoa = """
            INSERT INTO pessoa (
                cpf, nascimento, raca, estado_civil, nome, sexo,
                telefone_fixo, celular, email,
                identidade_rg, identidade_emissao, identidade_orgao, pis,
                endereco_cep, endereco_bairro, endereco_numero,
                nome_pai, nome_mae,
                escolaridade_nivel, escolaridade_instituicao, escolaridade_curso
            ) VALUES (
                %(cpf)s, %(nascimento)s, %(raca)s, %(estado_civil)s, %(nome)s, %(sexo)s,
                %(telefone_fixo)s, %(celular)s, %(email)s,
                %(identidade_rg)s, %(identidade_emissao)s, %(identidade_orgao)s, %(pis)s,
                %(endereco_cep)s, %(endereco_bairro)s, %(endereco_numero)s,
                %(nome_pai)s, %(nome_mae)s,
                %(escolaridade_nivel)s, %(escolaridade_instituicao)s, %(escolaridade_curso)s
            );
        """

        sql_educando = """
            INSERT INTO educando (
                cpf, situacao_socioeconomica, num_pessoas_familia, renda_familiar,
                programa_transferencia, tipo_moradia, motivo_ingresso
            ) VALUES (
                %(cpf)s, %(situacao_socioeconomica)s, %(num_pessoas_familia)s, %(renda_familiar)s,
                %(programa_transferencia)s, %(tipo_moradia)s, %(motivo_ingresso)s
            );
        """

        dados_educando_comp = {
            "cpf": cpf,
            "situacao_socioeconomica": dados_educando.get("situacao_socioeconomica"),
            "num_pessoas_familia": dados_educando.get("num_pessoas_familia"),
            "renda_familiar": dados_educando.get("renda_familiar"),
            "programa_transferencia": dados_educando.get("programa_transferencia"),
            "tipo_moradia": dados_educando.get("tipo_moradia"),
            "motivo_ingresso": dados_educando.get("motivo_ingresso")
        }

        try:
            with get_cursor() as cur:
                cur.execute(sql_pessoa, dados_pessoa)
                cur.execute(sql_educando, dados_educando_comp)
            logger.info("educando_criado", cpf=cpf)
            return str(cpf)
        except Exception as e:
            logger.error("erro_criar_educando", cpf=cpf, error=str(e))
            if "duplicate key" in str(e).lower():
                raise ConflictError("Educando", str(cpf)) from e
            raise DatabaseError("Erro ao criar educando", e) from e

    @staticmethod
    def buscar_educando_por_cpf(cpf: str) -> dict:
        sql = """
            SELECT
                e.cpf, p.nome, p.nascimento, p.raca, p.sexo, p.celular, p.email,
                p.endereco_cep, p.endereco_bairro, p.endereco_numero,
                p.nome_mae, p.nome_pai, p.escolaridade_instituicao,
                e.situacao_socioeconomica, e.num_pessoas_familia, e.renda_familiar,
                e.programa_transferencia, e.tipo_moradia, e.motivo_ingresso
            FROM educando e
            INNER JOIN pessoa p ON e.cpf = p.cpf
            WHERE e.cpf = %s;
        """
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (cpf,))
            res = cur.fetchone()

        if not res:
            raise NotFoundError("Educando", cpf)

        logger.debug("educando_buscado", cpf=cpf)
        return dict(res)

    @staticmethod
    def listar_educandos() -> list[dict]:
        sql = """
            SELECT
                e.cpf, p.nome, p.nascimento, e.situacao_socioeconomica,
                e.renda_familiar, e.programa_transferencia
            FROM educando e
            INNER JOIN pessoa p ON e.cpf = p.cpf
            ORDER BY p.nome ASC;
        """
        with get_cursor(commit=False) as cur:
            cur.execute(sql)
            res = cur.fetchall()

        logger.debug("educandos_listados", count=len(res))
        return [dict(r) for r in res]

    @staticmethod
    def atualizar_educando(
        cpf: str,
        dados_pessoa: dict | None = None,
        dados_educando: dict | None = None
    ) -> bool:
        EducandoService.buscar_educando_por_cpf(cpf)

        try:
            with get_cursor() as cur:
                if dados_pessoa:
                    campos_p = [f"{k} = %({k})s" for k in dados_pessoa]
                    if campos_p:
                        sql_p = f"UPDATE pessoa SET {', '.join(campos_p)} WHERE cpf = %(cpf_target)s;"
                        cur.execute(sql_p, {**dados_pessoa, "cpf_target": cpf})

                if dados_educando:
                    campos_e = [f"{k} = %({k})s" for k in dados_educando]
                    if campos_e:
                        sql_e = f"UPDATE educando SET {', '.join(campos_e)} WHERE cpf = %(cpf_target)s;"
                        cur.execute(sql_e, {**dados_educando, "cpf_target": cpf})

            logger.info("educando_atualizado", cpf=cpf)
            return True
        except Exception as e:
            logger.error("erro_atualizar_educando", cpf=cpf, error=str(e))
            raise DatabaseError("Erro ao atualizar educando", e) from e

    @staticmethod
    def deletar_educando(cpf: str) -> bool:
        EducandoService.buscar_educando_por_cpf(cpf)

        try:
            with get_cursor() as cur:
                cur.execute("DELETE FROM educando_doenca_cronica WHERE educando_cpf = %s;", (cpf,))
                cur.execute("DELETE FROM responsabilidade WHERE educando_cpf = %s;", (cpf,))
                cur.execute("DELETE FROM educando WHERE cpf = %s;", (cpf,))
                cur.execute("DELETE FROM pessoa WHERE cpf = %s;", (cpf,))
            logger.info("educando_deletado", cpf=cpf)
            return True
        except Exception as e:
            logger.error("erro_deletar_educando", cpf=cpf, error=str(e))
            raise DatabaseError("Erro ao deletar educando", e) from e


class ResponsavelService:
    @staticmethod
    def criar_responsavel(dados_responsavel: dict) -> str:
        sql = """
            INSERT INTO responsavel (
                cpf, nome, rg, profissao, tipo_trabalho, local_trabalho,
                telefone_trabalho, escolaridade
            ) VALUES (
                %(cpf)s, %(nome)s, %(rg)s, %(profissao)s, %(tipo_trabalho)s, %(local_trabalho)s,
                %(telefone_trabalho)s, %(escolaridade)s
            );
        """
        try:
            with get_cursor() as cur:
                cur.execute(sql, dados_responsavel)
            logger.info("responsavel_criado", cpf=dados_responsavel["cpf"])
            return str(dados_responsavel["cpf"])
        except Exception as e:
            logger.error("erro_criar_responsavel", cpf=dados_responsavel.get("cpf"), error=str(e))
            if "duplicate key" in str(e).lower():
                raise ConflictError("Responsável", str(dados_responsavel.get("cpf", ""))) from e
            raise DatabaseError("Erro ao criar responsável", e) from e

    @staticmethod
    def buscar_responsavel_por_cpf(cpf: str) -> dict:
        sql = "SELECT * FROM responsavel WHERE cpf = %s;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (cpf,))
            res = cur.fetchone()

        if not res:
            raise NotFoundError("Responsável", cpf)

        return dict(res)

    @staticmethod
    def listar_responsaveis() -> list[dict]:
        sql = "SELECT cpf, nome, profissao, telefone_trabalho FROM responsavel ORDER BY nome ASC;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql)
            res = cur.fetchall()
        return [dict(r) for r in res]

    @staticmethod
    def atualizar_responsavel(cpf: str, dados_responsavel: dict) -> bool:
        ResponsavelService.buscar_responsavel_por_cpf(cpf)

        campos = [f"{k} = %({k})s" for k in dados_responsavel]
        if not campos:
            return False

        sql = f"UPDATE responsavel SET {', '.join(campos)} WHERE cpf = %(cpf_target)s;"
        try:
            with get_cursor() as cur:
                cur.execute(sql, {**dados_responsavel, "cpf_target": cpf})
            logger.info("responsavel_atualizado", cpf=cpf)
            return True
        except Exception as e:
            logger.error("erro_atualizar_responsavel", cpf=cpf, error=str(e))
            raise DatabaseError("Erro ao atualizar responsável", e) from e

    @staticmethod
    def deletar_responsavel(cpf: str) -> bool:
        ResponsavelService.buscar_responsavel_por_cpf(cpf)

        try:
            with get_cursor() as cur:
                cur.execute("DELETE FROM responsabilidade WHERE responsavel_cpf = %s;", (cpf,))
                cur.execute("DELETE FROM responsavel WHERE cpf = %s;", (cpf,))
            logger.info("responsavel_deletado", cpf=cpf)
            return True
        except Exception as e:
            logger.error("erro_deletar_responsavel", cpf=cpf, error=str(e))
            raise DatabaseError("Erro ao deletar responsável", e) from e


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
    def vincular_responsavel(educando_cpf: str, responsavel_cpf: str, vinculo: str) -> bool:
        sql = """
            INSERT INTO responsabilidade (educando_cpf, responsavel_cpf, vinculo)
            VALUES (%s, %s, %s);
        """
        identificador = f"{educando_cpf} / {responsavel_cpf}"
        try:
            with get_cursor() as cur:
                cur.execute(sql, (educando_cpf, responsavel_cpf, vinculo))
            logger.info("responsabilidade_criada", educando_cpf=educando_cpf, responsavel_cpf=responsavel_cpf)
            return True
        except UniqueViolation as e:
            raise ConflictError("Responsabilidade", identificador, "Responsável já vinculado ao educando.") from e
        except ForeignKeyViolation as e:
            raise NotFoundError("Educando ou responsável", identificador) from e
        except Exception as e:
            logger.error("erro_vincular_responsavel", educando_cpf=educando_cpf, responsavel_cpf=responsavel_cpf, error=str(e))
            raise DatabaseError("Erro ao vincular responsável", e) from e

    @staticmethod
    def buscar_responsabilidade(educando_cpf: str, responsavel_cpf: str) -> dict:
        sql = ResponsabilidadeService._SELECT + " WHERE resp.educando_cpf = %s AND resp.responsavel_cpf = %s;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (educando_cpf, responsavel_cpf))
            res = cur.fetchone()

        if not res:
            raise NotFoundError("Responsabilidade", f"{educando_cpf} / {responsavel_cpf}")

        return dict(res)

    @staticmethod
    def listar_responsaveis_do_educando(educando_cpf: str) -> list[dict]:
        sql = ResponsabilidadeService._SELECT + " WHERE resp.educando_cpf = %s;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (educando_cpf,))
            res = cur.fetchall()
        return [dict(r) for r in res]

    @staticmethod
    def desvincular_responsavel(educando_cpf: str, responsavel_cpf: str) -> bool:
        sql = "DELETE FROM responsabilidade WHERE educando_cpf = %s AND responsavel_cpf = %s;"
        with get_cursor() as cur:
            cur.execute(sql, (educando_cpf, responsavel_cpf))
        logger.info("responsabilidade_removida", educando_cpf=educando_cpf, responsavel_cpf=responsavel_cpf)
        return True


class DoencaCronicaService:
    @staticmethod
    def adicionar_doenca_cronica(
        educando_cpf: str, nome_doenca: str, medicamento_continuo: str | None, observacoes: str | None
    ) -> int:
        sql = """
            INSERT INTO educando_doenca_cronica (
                educando_cpf, nome_doenca, medicamento_continuo, observacoes
            ) VALUES (
                %s, %s, %s, %s
            ) RETURNING id;
        """
        try:
            with get_cursor() as cur:
                cur.execute(sql, (educando_cpf, nome_doenca, medicamento_continuo, observacoes))
                row = cur.fetchone()
                if not row:
                    raise DatabaseError("Erro ao obter ID da doença crônica inserida")
                doenca_id = int(row["id"])
            logger.info("doenca_cronica_adicionada", educando_cpf=educando_cpf, doenca_id=doenca_id)
            return doenca_id
        except ForeignKeyViolation as e:
            raise NotFoundError("Educando", educando_cpf) from e
        except Exception as e:
            logger.error("erro_adicionar_doenca_cronica", educando_cpf=educando_cpf, error=str(e))
            raise DatabaseError("Erro ao adicionar doença crônica", e) from e

    @staticmethod
    def buscar_doenca_cronica(doenca_id: int) -> dict:
        sql = """
            SELECT id, educando_cpf, nome_doenca, medicamento_continuo, observacoes
            FROM educando_doenca_cronica
            WHERE id = %s;
        """
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (doenca_id,))
            res = cur.fetchone()

        if not res:
            raise NotFoundError("Doença crônica", str(doenca_id))

        return dict(res)

    @staticmethod
    def listar_doencas_cronicas(educando_cpf: str) -> list[dict]:
        sql = """
            SELECT id, educando_cpf, nome_doenca, medicamento_continuo, observacoes
            FROM educando_doenca_cronica
            WHERE educando_cpf = %s;
        """
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (educando_cpf,))
            res = cur.fetchall()
        return [dict(r) for r in res]

    @staticmethod
    def atualizar_doenca_cronica(doenca_id: int, dados_doenca: dict) -> bool:
        DoencaCronicaService.buscar_doenca_cronica(doenca_id)

        campos = [f"{k} = %({k})s" for k in dados_doenca]
        if not campos:
            return False

        sql = f"UPDATE educando_doenca_cronica SET {', '.join(campos)} WHERE id = %(id_target)s;"
        try:
            with get_cursor() as cur:
                cur.execute(sql, {**dados_doenca, "id_target": doenca_id})
            logger.info("doenca_cronica_atualizada", doenca_id=doenca_id)
            return True
        except Exception as e:
            logger.error("erro_atualizar_doenca_cronica", doenca_id=doenca_id, error=str(e))
            raise DatabaseError("Erro ao atualizar doença crônica", e) from e

    @staticmethod
    def deletar_doenca_cronica(doenca_id: int) -> bool:
        sql = "DELETE FROM educando_doenca_cronica WHERE id = %s;"
        with get_cursor() as cur:
            cur.execute(sql, (doenca_id,))
        logger.info("doenca_cronica_deletada", doenca_id=doenca_id)
        return True
