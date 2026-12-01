from typing import Any

from psycopg.errors import UniqueViolation

from management_service.core.exceptions import ConflictError, NotFoundError
from management_service.core.logging import get_logger
from management_service.db.connection import get_cursor
from management_service.services.pessoa import (
    PESSOA_SELECT,
    PROJETOS_DA_PESSOA,
    adicionar_projetos,
    criar_ou_reaproveitar_pessoa,
    remover_pessoa_sem_papel,
    salvar_pessoa,
    substituir_projetos,
)

logger = get_logger(__name__)

_SELECT = f"""
    SELECT {PESSOA_SELECT}, f.tipo, f.cnpj, f.ctps, {PROJETOS_DA_PESSOA}
    FROM funcionario f
    JOIN pessoa p ON p.cpf = f.cpf
"""


def _dados_funcionario(cpf: str, dados: dict[str, Any]) -> dict[str, Any]:
    return {"cpf": cpf, "tipo": dados.get("tipo"), "cnpj": dados.get("cnpj"), "ctps": dados.get("ctps")}


class FuncionarioService:
    @staticmethod
    def listar_funcionarios() -> list[dict]:
        with get_cursor(commit=False) as cur:
            cur.execute(_SELECT + " ORDER BY p.nome;")
            return [dict(linha) for linha in cur.fetchall()]

    @staticmethod
    def buscar_funcionario_por_cpf(cpf: str) -> dict:
        with get_cursor(commit=False) as cur:
            cur.execute(_SELECT + " WHERE f.cpf = %s;", (cpf,))
            linha = cur.fetchone()
        if not linha:
            raise NotFoundError("Funcionário", cpf)
        return dict(linha)

    @staticmethod
    def criar_funcionario(cpf: str, dados: dict[str, Any]) -> str:
        """Pessoa, papel e projetos numa transação.
        Se o CPF já é de alguém com outro papel e o nome bate, a pessoa é reaproveitada
        (veja `criar_ou_reaproveitar_pessoa`); nome diferente vira 409."""
        try:
            with get_cursor() as cur:
                cur.execute("SELECT 1 FROM funcionario WHERE cpf = %s;", (cpf,))
                if cur.fetchone():
                    raise ConflictError("Funcionário", cpf, "CPF já cadastrado como funcionário.")
                criar_ou_reaproveitar_pessoa(cur, cpf, dados, "Funcionário")
                cur.execute(
                    "INSERT INTO funcionario (cpf, tipo, cnpj, ctps) VALUES (%(cpf)s, %(tipo)s, %(cnpj)s, %(ctps)s);",
                    _dados_funcionario(cpf, dados),
                )
                adicionar_projetos(cur, cpf, dados.get("projeto_ids", []))
        except UniqueViolation as e:
            raise ConflictError("Funcionário", cpf, "CPF já cadastrado como funcionário.") from e
        logger.info("funcionario_criado", cpf=cpf)
        return cpf

    @staticmethod
    def atualizar_funcionario(cpf: str, dados: dict[str, Any]) -> None:
        """Substitui o item inteiro: campo omitido vira null e `projetoIds` omitido vira lista vazia."""
        with get_cursor() as cur:
            cur.execute(
                "UPDATE funcionario SET tipo = %(tipo)s, cnpj = %(cnpj)s, ctps = %(ctps)s WHERE cpf = %(cpf)s;",
                _dados_funcionario(cpf, dados),
            )
            if cur.rowcount == 0:
                raise NotFoundError("Funcionário", cpf)
            salvar_pessoa(cur, cpf, dados)
            substituir_projetos(cur, cpf, dados.get("projeto_ids", []))
        logger.info("funcionario_atualizado", cpf=cpf)

    @staticmethod
    def deletar_funcionario(cpf: str) -> None:
        """Remove o papel. A pessoa só sai junto se não for também educando."""
        with get_cursor() as cur:
            cur.execute("DELETE FROM funcionario WHERE cpf = %s;", (cpf,))
            if cur.rowcount == 0:
                raise NotFoundError("Funcionário", cpf)
            remover_pessoa_sem_papel(cur, cpf)
        logger.info("funcionario_deletado", cpf=cpf)
