import calendar
from datetime import date
from typing import Any

from psycopg.errors import ForeignKeyViolation, UniqueViolation

from management_service.core.exceptions import ConflictError, NotFoundError, ReferenciaInvalidaError
from management_service.core.logging import get_logger
from management_service.db.connection import get_cursor

logger = get_logger(__name__)


FINANCIADOR_COLUNAS = ("cnpj", "nome", "representante", "telefone", "endereco_cep", "endereco_bairro", "endereco_numero")


class FinanciadorService:
    @staticmethod
    def criar_financiador(dados: dict[str, Any]) -> str:
        try:
            with get_cursor() as cur:
                cur.execute(
                    f"""
                    INSERT INTO financiador ({", ".join(FINANCIADOR_COLUNAS)})
                    VALUES ({", ".join(f"%({coluna})s" for coluna in FINANCIADOR_COLUNAS)});
                    """,
                    {coluna: dados.get(coluna) for coluna in FINANCIADOR_COLUNAS},
                )
        except UniqueViolation as e:
            raise ConflictError("Financiador", dados["cnpj"], "CNPJ já cadastrado.") from e
        logger.info("financiador_criado", cnpj=dados["cnpj"])
        return str(dados["cnpj"])

    @staticmethod
    def buscar_financiador_por_cnpj(cnpj: str) -> dict:
        with get_cursor(commit=False) as cur:
            cur.execute("SELECT * FROM financiador WHERE cnpj = %s;", (cnpj,))
            linha = cur.fetchone()
        if not linha:
            raise NotFoundError("Financiador", cnpj)
        return dict(linha)

    @staticmethod
    def listar_financiadores() -> list[dict]:
        with get_cursor(commit=False) as cur:
            cur.execute("SELECT * FROM financiador ORDER BY nome;")
            return [dict(linha) for linha in cur.fetchall()]

    @staticmethod
    def atualizar_financiador(cnpj: str, dados: dict[str, Any]) -> None:
        """Substitui o item inteiro (o CNPJ não muda)."""
        colunas = FINANCIADOR_COLUNAS[1:]
        with get_cursor() as cur:
            cur.execute(
                f"UPDATE financiador SET {', '.join(f'{c} = %({c})s' for c in colunas)} WHERE cnpj = %(cnpj)s;",
                {**{c: dados.get(c) for c in colunas}, "cnpj": cnpj},
            )
            if cur.rowcount == 0:
                raise NotFoundError("Financiador", cnpj)
        logger.info("financiador_atualizado", cnpj=cnpj)

    @staticmethod
    def deletar_financiador(cnpj: str) -> None:
        try:
            with get_cursor() as cur:
                cur.execute("DELETE FROM financiador WHERE cnpj = %s;", (cnpj,))
                if cur.rowcount == 0:
                    raise NotFoundError("Financiador", cnpj)
        except ForeignKeyViolation as e:
            raise ConflictError("Financiador", cnpj, "Há projetos vinculados a este financiador.") from e
        logger.info("financiador_deletado", cnpj=cnpj)


# `situacao` e `totalParticipantes` são calculados na leitura (data do servidor).
_SELECT_PROJETO = """
    SELECT
        p.id, p.nome, p.tipo, p.data_inicio, p.data_fim,
        CASE
            WHEN p.data_inicio > CURRENT_DATE THEN 'nao_iniciado'
            WHEN p.data_fim < CURRENT_DATE THEN 'encerrado'
            ELSE 'em_andamento'
        END AS situacao,
        p.financiador_cnpj,
        f.nome AS financiador_nome,
        (SELECT COUNT(*) FROM participacao_pessoa_projeto ppp WHERE ppp.projeto_id = p.id) AS total_participantes
    FROM projeto p
    LEFT JOIN financiador f ON f.cnpj = p.financiador_cnpj
"""

PROJETO_COLUNAS = ("nome", "tipo", "data_inicio", "data_fim", "financiador_cnpj")


def _escapar_like(texto: str) -> str:
    return texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class ProjetoService:
    @staticmethod
    def listar_projetos(
        nome: str | None = None,
        tipos: list[str] | None = None,
        financiadores: list[str] | None = None,
        periodo: date | None = None,
    ) -> list[dict]:
        """Filtros combinam com E; valores de um mesmo filtro (listas) combinam com OU.
        `periodo`: projetos ativos em algum dia do mês dessa data."""
        condicoes: list[str] = []
        parametros: dict[str, Any] = {}

        if nome:
            condicoes.append("p.nome ILIKE %(nome)s")
            parametros["nome"] = f"%{_escapar_like(nome)}%"
        if tipos:
            condicoes.append("p.tipo = ANY(%(tipos)s)")
            parametros["tipos"] = tipos
        if financiadores:
            condicoes.append("p.financiador_cnpj = ANY(%(financiadores)s)")
            parametros["financiadores"] = financiadores
        if periodo:
            ultimo_dia = calendar.monthrange(periodo.year, periodo.month)[1]
            condicoes.append("p.data_inicio <= %(fim_mes)s AND (p.data_fim IS NULL OR p.data_fim >= %(inicio_mes)s)")
            parametros["inicio_mes"] = periodo.replace(day=1)
            parametros["fim_mes"] = periodo.replace(day=ultimo_dia)

        where = f" WHERE {' AND '.join(condicoes)}" if condicoes else ""
        with get_cursor(commit=False) as cur:
            cur.execute(_SELECT_PROJETO + where + " ORDER BY p.data_inicio DESC, p.id DESC;", parametros or None)
            return [dict(linha) for linha in cur.fetchall()]

    @staticmethod
    def buscar_projeto_por_id(projeto_id: int) -> dict:
        with get_cursor(commit=False) as cur:
            cur.execute(_SELECT_PROJETO + " WHERE p.id = %s;", (projeto_id,))
            linha = cur.fetchone()
        if not linha:
            raise NotFoundError("Projeto", str(projeto_id))
        return dict(linha)

    @staticmethod
    def criar_projeto(dados: dict[str, Any]) -> int:
        try:
            with get_cursor() as cur:
                cur.execute(
                    f"""
                    INSERT INTO projeto ({", ".join(PROJETO_COLUNAS)})
                    VALUES ({", ".join(f"%({coluna})s" for coluna in PROJETO_COLUNAS)})
                    RETURNING id;
                    """,
                    {coluna: dados.get(coluna) for coluna in PROJETO_COLUNAS},
                )
                linha = cur.fetchone()
        except ForeignKeyViolation as e:
            raise ReferenciaInvalidaError("Financiador", str(dados.get("financiador_cnpj"))) from e
        assert linha is not None
        projeto_id = int(linha["id"])
        logger.info("projeto_criado", projeto_id=projeto_id)
        return projeto_id

    @staticmethod
    def atualizar_projeto(projeto_id: int, dados: dict[str, Any]) -> None:
        """Substitui o item inteiro: campo omitido vira null."""
        try:
            with get_cursor() as cur:
                cur.execute(
                    f"""
                    UPDATE projeto SET {", ".join(f"{coluna} = %({coluna})s" for coluna in PROJETO_COLUNAS)}
                    WHERE id = %(id)s;
                    """,
                    {**{coluna: dados.get(coluna) for coluna in PROJETO_COLUNAS}, "id": projeto_id},
                )
                if cur.rowcount == 0:
                    raise NotFoundError("Projeto", str(projeto_id))
        except ForeignKeyViolation as e:
            raise ReferenciaInvalidaError("Financiador", str(dados.get("financiador_cnpj"))) from e
        logger.info("projeto_atualizado", projeto_id=projeto_id)

    @staticmethod
    def deletar_projeto(projeto_id: int) -> None:
        """As atividades do projeto ficam, sem projeto (FK com ON DELETE SET NULL); as participações saem."""
        with get_cursor() as cur:
            cur.execute("DELETE FROM participacao_pessoa_projeto WHERE projeto_id = %s;", (projeto_id,))
            cur.execute("DELETE FROM projeto WHERE id = %s;", (projeto_id,))
            if cur.rowcount == 0:
                raise NotFoundError("Projeto", str(projeto_id))
        logger.info("projeto_deletado", projeto_id=projeto_id)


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
    def vincular_pessoa_projeto(pessoa_cpf: str, projeto_id: int) -> None:
        identificador = f"{pessoa_cpf} / projeto {projeto_id}"
        try:
            with get_cursor() as cur:
                cur.execute(
                    "INSERT INTO participacao_pessoa_projeto (pessoa_cpf, projeto_id) VALUES (%s, %s);",
                    (pessoa_cpf, projeto_id),
                )
        except UniqueViolation as e:
            raise ConflictError("Participação em projeto", identificador, "Pessoa já vinculada ao projeto.") from e
        except ForeignKeyViolation as e:
            raise NotFoundError("Pessoa ou projeto", identificador) from e
        logger.info("pessoa_vinculada_projeto", pessoa_cpf=pessoa_cpf, projeto_id=projeto_id)

    @staticmethod
    def buscar_participacao(pessoa_cpf: str, projeto_id: int) -> dict:
        sql = ParticipacaoPessoaProjetoService._SELECT + " WHERE ppp.pessoa_cpf = %s AND ppp.projeto_id = %s;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (pessoa_cpf, projeto_id))
            linha = cur.fetchone()
        if not linha:
            raise NotFoundError("Participação em projeto", f"{pessoa_cpf} / projeto {projeto_id}")
        return dict(linha)

    @staticmethod
    def listar_pessoas_do_projeto(projeto_id: int) -> list[dict]:
        sql = ParticipacaoPessoaProjetoService._SELECT + " WHERE ppp.projeto_id = %s ORDER BY p.nome ASC;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, (projeto_id,))
            return [dict(linha) for linha in cur.fetchall()]

    @staticmethod
    def desvincular_pessoa_projeto(pessoa_cpf: str, projeto_id: int) -> None:
        with get_cursor() as cur:
            cur.execute(
                "DELETE FROM participacao_pessoa_projeto WHERE pessoa_cpf = %s AND projeto_id = %s;",
                (pessoa_cpf, projeto_id),
            )
        logger.info("pessoa_desvinculada_projeto", pessoa_cpf=pessoa_cpf, projeto_id=projeto_id)
