"""
CRUD para a entidade Atividade e a chamada/presença (Participação Pessoa-Atividade).

Regras de Negócio:
- 'atividade' é vinculada a um 'projeto'.
- 'participacao_pessoa_atividade' controla a presença/frequência das pessoas na atividade.
"""

from typing import Dict, Any, List, Optional
import sys
import os

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from database.db import get_connection, to_json


# ==============================================================================
# 1. CRUD: ATIVIDADE
# ==============================================================================

def criar_atividade(conn, atividade_id: int, titulo: str, data_hora: str, projeto_id: int) -> int:
    """
    Cadastra uma nova atividade vinculada a um projeto.
    """
    sql = """
        INSERT INTO atividade (id, titulo, data_hora, projeto_id)
        VALUES (%s, %s, %s, %s);
    """
    with conn.cursor() as cur:
        cur.execute(sql, (atividade_id, titulo, data_hora, projeto_id))
    conn.commit()
    return atividade_id


def buscar_atividade_por_id(conn, atividade_id: int) -> str:
    """
    Busca uma atividade pelo ID trazendo os dados do projeto associado via JOIN retornando JSON.
    """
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
    with conn.cursor() as cur:
        cur.execute(sql, (atividade_id,))
        res = cur.fetchone()
        return to_json(dict(res) if res else None)


def listar_atividades_por_projeto(conn, projeto_id: int) -> str:
    """
    Lista todas as atividades de um projeto ordenadas cronologicamente em JSON.
    """
    sql = """
        SELECT id, titulo, data_hora
        FROM atividade
        WHERE projeto_id = %s
        ORDER BY data_hora ASC;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (projeto_id,))
        res = cur.fetchall()
        return to_json([dict(r) for r in res])


def atualizar_atividade(
    conn, 
    atividade_id: int, 
    titulo: Optional[str] = None, 
    data_hora: Optional[str] = None, 
    projeto_id: Optional[str] = None
) -> bool:
    """
    Atualiza título, data_hora ou projeto_id de uma atividade.
    """
    dados = {}
    if titulo is not None:
        dados["titulo"] = titulo
    if data_hora is not None:
        dados["data_hora"] = data_hora
    if projeto_id is not None:
        dados["projeto_id"] = projeto_id

    if not dados:
        return False

    campos = [f"{k} = %({k})s" for k in dados.keys()]
    sql = f"UPDATE atividade SET {', '.join(campos)} WHERE id = %(id_target)s;"
    with conn.cursor() as cur:
        cur.execute(sql, {**dados, "id_target": atividade_id})
    conn.commit()
    return True


def deletar_atividade(conn, atividade_id: int) -> bool:
    """
    Exclui a atividade e os registros de presença em transação atômica.
    """
    with conn.cursor() as cur:
        cur.execute("DELETE FROM participacao_pessoa_atividade WHERE atividade_id = %s;", (atividade_id,))
        cur.execute("DELETE FROM atividade WHERE id = %s;", (atividade_id,))
    conn.commit()
    return True


# ==============================================================================
# 2. CRUD: PARTICIPAÇÃO / PRESENÇA NA ATIVIDADE (participacao_pessoa_atividade)
# ==============================================================================

def registrar_participante_atividade(conn, pessoa_cpf: str, atividade_id: int, presenca: bool = False) -> bool:
    """
    Inscreve uma pessoa na atividade com estado inicial de presença.
    """
    sql = """
        INSERT INTO participacao_pessoa_atividade (pessoa_cpf, atividade_id, presenca)
        VALUES (%s, %s, %s);
    """
    with conn.cursor() as cur:
        cur.execute(sql, (pessoa_cpf, atividade_id, presenca))
    conn.commit()
    return True


def marcar_presenca_atividade(conn, pessoa_cpf: str, atividade_id: int, presenca: bool = True) -> bool:
    """
    Atualiza o status de presença de uma pessoa na atividade.
    """
    sql = """
        UPDATE participacao_pessoa_atividade
        SET presenca = %s
        WHERE pessoa_cpf = %s AND atividade_id = %s;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (presenca, pessoa_cpf, atividade_id))
    conn.commit()
    return True


def listar_participantes_atividade(conn, atividade_id: int) -> str:
    """
    Retorna a lista de chamada da atividade com o status de presença e dados pessoais em JSON.
    """
    sql = """
        SELECT 
            ppa.atividade_id,
            a.titulo AS atividade_titulo,
            p.cpf AS pessoa_cpf,
            p.nome AS pessoa_nome,
            ppa.presenca
        FROM participacao_pessoa_atividade ppa
        INNER JOIN atividade a ON ppa.atividade_id = a.id
        INNER JOIN pessoa p ON ppa.pessoa_cpf = p.cpf
        WHERE ppa.atividade_id = %s
        ORDER BY p.nome ASC;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (atividade_id,))
        res = cur.fetchall()
        return to_json([dict(r) for r in res])


def remover_participante_atividade(conn, pessoa_cpf: str, atividade_id: int) -> bool:
    """
    Remove uma pessoa da lista da atividade.
    """
    sql = "DELETE FROM participacao_pessoa_atividade WHERE pessoa_cpf = %s AND atividade_id = %s;"
    with conn.cursor() as cur:
        cur.execute(sql, (pessoa_cpf, atividade_id))
    conn.commit()
    return True


# ==============================================================================
# EXEMPLO DE USO / TESTE MANUAL
# ==============================================================================
if __name__ == "__main__":
    print("Módulo entidades/atividade.py carregado com sucesso.")
