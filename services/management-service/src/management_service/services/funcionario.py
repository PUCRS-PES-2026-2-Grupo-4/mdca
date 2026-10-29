
from management_service.core.exceptions import ConflictError, DatabaseError, NotFoundError
from management_service.core.logging import get_logger
from management_service.db.connection import get_cursor

logger = get_logger(__name__)


class FuncionarioService:
    @staticmethod
    def criar_funcionario(
        dados_pessoa: dict,
        dados_funcionario: dict
    ) -> str:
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

        sql_funcionario = """
            INSERT INTO funcionario (
                cpf, tipo, cnpj, ctps
            ) VALUES (
                %(cpf)s, %(tipo)s, %(cnpj)s, %(ctps)s
            );
        """

        dados_funcionario_comp = {
            "cpf": cpf,
            "tipo": dados_funcionario.get("tipo"),
            "cnpj": dados_funcionario.get("cnpj"),
            "ctps": dados_funcionario.get("ctps")
        }

        try:
            with get_cursor() as cur:
                cur.execute(sql_pessoa, dados_pessoa)
                cur.execute(sql_funcionario, dados_funcionario_comp)
            logger.info("funcionario_criado", cpf=cpf)
            return str(cpf)
        except Exception as e:
            logger.error("erro_criar_funcionario", cpf=cpf, error=str(e))
            if "duplicate key" in str(e).lower():
                raise ConflictError("Funcionário", str(cpf)) from e
            raise DatabaseError("Erro ao criar funcionário", e) from e

    @staticmethod
    def buscar_funcionario_por_cpf(cpf: str) -> dict:
        sql = """
            SELECT
                f.cpf,
                p.nome,
                p.nascimento,
                p.raca,
                p.estado_civil,
                p.sexo,
                p.telefone_fixo,
                p.celular,
                p.email,
                p.identidade_rg,
                p.identidade_emissao,
                p.identidade_orgao,
                p.pis,
                p.endereco_cep,
                p.endereco_bairro,
                p.endereco_numero,
                p.nome_pai,
                p.nome_mae,
                p.escolaridade_nivel,
                p.escolaridade_instituicao,
                p.escolaridade_curso,
                f.tipo,
                f.cnpj,
                f.ctps
            FROM funcionario f
            INNER JOIN pessoa p ON f.cpf = p.cpf
            WHERE f.cpf = %s;
        """
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (cpf,))
            resultado = cur.fetchone()

        if not resultado:
            raise NotFoundError("Funcionário", cpf)

        logger.debug("funcionario_buscado", cpf=cpf)
        return dict(resultado)

    @staticmethod
    def listar_funcionarios() -> list[dict]:
        sql = """
            SELECT
                f.cpf,
                p.nome,
                p.email,
                p.celular,
                p.escolaridade_nivel,
                p.escolaridade_curso,
                f.tipo,
                f.ctps,
                f.cnpj
            FROM funcionario f
            INNER JOIN pessoa p ON f.cpf = p.cpf
            ORDER BY p.nome ASC;
        """
        with get_cursor(commit=False) as cur:
            cur.execute(sql)
            resultados = cur.fetchall()

        logger.debug("funcionarios_listados", count=len(resultados))
        return [dict(r) for r in resultados]

    @staticmethod
    def atualizar_funcionario(
        cpf: str,
        dados_pessoa: dict | None = None,
        dados_funcionario: dict | None = None
    ) -> bool:
        # Verifica se existe
        FuncionarioService.buscar_funcionario_por_cpf(cpf)

        try:
            with get_cursor() as cur:
                if dados_pessoa:
                    campos_pessoa = [f"{chave} = %({chave})s" for chave in dados_pessoa]
                    if campos_pessoa:
                        sql_pessoa = f"UPDATE pessoa SET {', '.join(campos_pessoa)} WHERE cpf = %(cpf_target)s;"
                        params_pessoa = {**dados_pessoa, "cpf_target": cpf}
                        cur.execute(sql_pessoa, params_pessoa)

                if dados_funcionario:
                    campos_func = [f"{chave} = %({chave})s" for chave in dados_funcionario]
                    if campos_func:
                        sql_func = f"UPDATE funcionario SET {', '.join(campos_func)} WHERE cpf = %(cpf_target)s;"
                        params_func = {**dados_funcionario, "cpf_target": cpf}
                        cur.execute(sql_func, params_func)

            logger.info("funcionario_atualizado", cpf=cpf)
            return True
        except Exception as e:
            logger.error("erro_atualizar_funcionario", cpf=cpf, error=str(e))
            raise DatabaseError("Erro ao atualizar funcionário", e) from e

    @staticmethod
    def deletar_funcionario(cpf: str) -> bool:
        # Verifica se existe
        FuncionarioService.buscar_funcionario_por_cpf(cpf)

        sql_func = "DELETE FROM funcionario WHERE cpf = %s;"
        sql_pessoa = "DELETE FROM pessoa WHERE cpf = %s;"

        try:
            with get_cursor() as cur:
                cur.execute(sql_func, (cpf,))
                cur.execute(sql_pessoa, (cpf,))
            logger.info("funcionario_deletado", cpf=cpf)
            return True
        except Exception as e:
            logger.error("erro_deletar_funcionario", cpf=cpf, error=str(e))
            raise DatabaseError("Erro ao deletar funcionário", e) from e
