"""
CRUD para as entidades Projeto, Financiador e Participação Pessoa-Projeto.

Regras de Negócio:
- 'financiador' é a entidade patrocinadora que pode financiar múltiplos projetos.
- 'projeto' possui chave primária inteira e referência a 'financiador'.
- 'participacao_pessoa_projeto' aloca pessoas (educandos, funcionários, etc.) nos projetos.
"""

from typing import Dict, Any, List, Optional
import sys
import os

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from database.db import get_connection, to_json


# ==============================================================================
# 1. CRUD: FINANCIADOR
# ==============================================================================

def criar_financiador(conn, dados_financiador: Dict[str, Any]) -> str:
    """
    Cadastra um novo financiador.
    """
    sql = """
        INSERT INTO financiador (
            cnpj, representante, telefone, nome,
            endereco_cep, endereco_bairro, endereco_numero
        ) VALUES (
            %(cnpj)s, %(representante)s, %(telefone)s, %(nome)s,
            %(endereco_cep)s, %(endereco_bairro)s, %(endereco_numero)s
        );
    """
    with conn.cursor() as cur:
        cur.execute(sql, dados_financiador)
    conn.commit()
    return dados_financiador["cnpj"]


def buscar_financiador_por_cnpj(conn, cnpj: str) -> str:
    """
    Busca um financiador pelo CNPJ retornando em JSON.
    """
    sql = "SELECT * FROM financiador WHERE cnpj = %s;"
    with conn.cursor() as cur:
        cur.execute(sql, (cnpj,))
        res = cur.fetchone()
        return to_json(dict(res) if res else None)


def listar_financiadores(conn) -> str:
    """
    Retorna a lista completa de financiadores em JSON.
    """
    sql = "SELECT cnpj, nome, representante, telefone FROM financiador ORDER BY nome ASC;"
    with conn.cursor() as cur:
        cur.execute(sql)
        res = cur.fetchall()
        return to_json([dict(r) for r in res])


def atualizar_financiador(conn, cnpj: str, dados_financiador: Dict[str, Any]) -> bool:
    """
    Atualiza os dados de um financiador.
    """
    campos = [f"{k} = %({k})s" for k in dados_financiador.keys()]
    if not campos:
        return False
    sql = f"UPDATE financiador SET {', '.join(campos)} WHERE cnpj = %(cnpj_target)s;"
    with conn.cursor() as cur:
        cur.execute(sql, {**dados_financiador, "cnpj_target": cnpj})
    conn.commit()
    return True


def deletar_financiador(conn, cnpj: str) -> bool:
    """
    Remove um financiador pelo CNPJ.
    """
    sql = "DELETE FROM financiador WHERE cnpj = %s;"
    with conn.cursor() as cur:
        cur.execute(sql, (cnpj,))
    conn.commit()
    return True


# ==============================================================================
# 2. CRUD: PROJETO
# ==============================================================================

def criar_projeto(
    conn, projeto_id: int, nome: str, data_inicio: str, data_fim: str, tipo: str, financiador_cnpj: Optional[str] = None
) -> int:
    """
    Cadastra um novo projeto.
    """
    sql = """
        INSERT INTO projeto (
            id, nome, data_inicio, data_fim, tipo, financiador_cnpj
        ) VALUES (
            %s, %s, %s, %s, %s, %s
        );
    """
    with conn.cursor() as cur:
        cur.execute(sql, (projeto_id, nome, data_inicio, data_fim, tipo, financiador_cnpj))
    conn.commit()
    return projeto_id


def buscar_projeto_por_id(conn, projeto_id: int) -> str:
    """
    Busca um projeto pelo ID trazendo informações do financiador via JOIN em formato JSON.
    """
    sql = """
        SELECT 
            p.id, p.nome AS projeto_nome, p.data_inicio, p.data_fim, p.tipo,
            f.cnpj AS financiador_cnpj, f.nome AS financiador_nome, f.representante
        FROM projeto p
        LEFT JOIN financiador f ON p.financiador_cnpj = f.cnpj
        WHERE p.id = %s;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (projeto_id,))
        res = cur.fetchone()
        return to_json(dict(res) if res else None)


def listar_projetos(conn) -> str:
    """
    Lista todos os projetos cadastrados em JSON.
    """
    sql = """
        SELECT 
            p.id, p.nome, p.tipo, p.data_inicio, p.data_fim,
            f.nome AS financiador_nome
        FROM projeto p
        LEFT JOIN financiador f ON p.financiador_cnpj = f.cnpj
        ORDER BY p.data_inicio DESC;
    """
    with conn.cursor() as cur:
        cur.execute(sql)
        res = cur.fetchall()
        return to_json([dict(r) for r in res])


def atualizar_projeto(conn, projeto_id: int, dados_projeto: Dict[str, Any]) -> bool:
    """
    Atualiza os dados de um projeto.
    """
    campos = [f"{k} = %({k})s" for k in dados_projeto.keys()]
    if not campos:
        return False
    sql = f"UPDATE projeto SET {', '.join(campos)} WHERE id = %(id_target)s;"
    with conn.cursor() as cur:
        cur.execute(sql, {**dados_projeto, "id_target": projeto_id})
    conn.commit()
    return True


def deletar_projeto(conn, projeto_id: int) -> bool:
    """
    Remove o projeto e suas participações/atividades dependentes em transação atômica.
    """
    with conn.cursor() as cur:
        # Exclui participações de pessoas no projeto
        cur.execute("DELETE FROM participacao_pessoa_projeto WHERE projeto_id = %s;", (projeto_id,))
        # Exclui presenças em atividades do projeto
        cur.execute("""
            DELETE FROM participacao_pessoa_atividade 
            WHERE atividade_id IN (SELECT id FROM atividade WHERE projeto_id = %s);
        """, (projeto_id,))
        # Exclui atividades do projeto
        cur.execute("DELETE FROM atividade WHERE projeto_id = %s;", (projeto_id,))
        # Exclui o projeto
        cur.execute("DELETE FROM projeto WHERE id = %s;", (projeto_id,))

    conn.commit()
    return True


# ==============================================================================
# 3. CRUD: PARTICIPAÇÃO PESSOA EM PROJETO (Tabela: participacao_pessoa_projeto)
# ==============================================================================

def vincular_pessoa_projeto(conn, pessoa_cpf: str, projeto_id: int) -> bool:
    """
    Aloca uma pessoa (educando, funcionário, etc.) em um projeto.
    """
    sql = "INSERT INTO participacao_pessoa_projeto (pessoa_cpf, projeto_id) VALUES (%s, %s);"
    with conn.cursor() as cur:
        cur.execute(sql, (pessoa_cpf, projeto_id))
    conn.commit()
    return True


def listar_pessoas_do_projeto(conn, projeto_id: int) -> str:
    """
    Lista todas as pessoas alocadas no projeto em JSON.
    """
    sql = """
        SELECT 
            ppp.projeto_id,
            p.cpf,
            p.nome,
            p.email,
            p.celular
        FROM participacao_pessoa_projeto ppp
        INNER JOIN pessoa p ON ppp.pessoa_cpf = p.cpf
        WHERE ppp.projeto_id = %s
        ORDER BY p.nome ASC;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (projeto_id,))
        res = cur.fetchall()
        return to_json([dict(r) for r in res])


def desvincular_pessoa_projeto(conn, pessoa_cpf: str, projeto_id: int) -> bool:
    """
    Desaloca uma pessoa de um projeto.
    """
    sql = "DELETE FROM participacao_pessoa_projeto WHERE pessoa_cpf = %s AND projeto_id = %s;"
    with conn.cursor() as cur:
        cur.execute(sql, (pessoa_cpf, projeto_id))
    conn.commit()
    return True


# ==============================================================================
# EXEMPLO DE USO / TESTE MANUAL
# ==============================================================================
if __name__ == "__main__":
    print("Módulo entidades/projeto.py carregado com sucesso.")
