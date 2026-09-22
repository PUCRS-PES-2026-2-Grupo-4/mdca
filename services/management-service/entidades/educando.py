"""
CRUD para as entidades Educando, Responsável e Doença Crônica.

Regras de Negócio:
- 'pessoa' é uma entidade abstrata. Ao criar/atualizar/excluir um Educando,
  os dados de 'pessoa' e 'educando' são gerenciados em transações atômicas.
- 'responsavel' é uma entidade concreta independente.
- 'responsabilidade' vincula Educando e Responsável.
- 'educando_doenca_cronica' armazena condições de saúde ligadas ao Educando.
"""

from typing import Dict, Any, List, Optional
import sys
import os

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from database.db import get_connection, to_json


# ==============================================================================
# 1. CRUD: EDUCANDO (E PESSOA SUBJACENTE)
# ==============================================================================

def criar_educando(conn, dados_pessoa: Dict[str, Any], dados_educando: Dict[str, Any]) -> str:
    """
    Insere um novo educando.
    Cria o registro em 'pessoa' e depois em 'educando' numa única transação.
    """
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

    with conn.cursor() as cur:
        cur.execute(sql_pessoa, dados_pessoa)
        cur.execute(sql_educando, dados_educando_comp)

    conn.commit()
    return cpf


def buscar_educando_por_cpf(conn, cpf: str) -> str:
    """
    Busca educando pelo CPF com dados da entidade abstrata 'pessoa' e retorna em JSON.
    """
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
    with conn.cursor() as cur:
        cur.execute(sql, (cpf,))
        res = cur.fetchone()
        return to_json(dict(res) if res else None)


def listar_educandos(conn) -> str:
    """
    Retorna todos os educandos cadastrados em JSON.
    """
    sql = """
        SELECT 
            e.cpf, p.nome, p.nascimento, e.situacao_socioeconomica,
            e.renda_familiar, e.programa_transferencia
        FROM educando e
        INNER JOIN pessoa p ON e.cpf = p.cpf
        ORDER BY p.nome ASC;
    """
    with conn.cursor() as cur:
        cur.execute(sql)
        res = cur.fetchall()
        return [dict(r) for r in res]


def atualizar_educando(
    conn, 
    cpf: str, 
    dados_pessoa: Optional[Dict[str, Any]] = None, 
    dados_educando: Optional[Dict[str, Any]] = None
) -> bool:
    """
    Atualiza dados do educando na tabela 'pessoa' e/ou 'educando'.
    """
    with conn.cursor() as cur:
        if dados_pessoa:
            campos_p = [f"{k} = %({k})s" for k in dados_pessoa.keys()]
            if campos_p:
                sql_p = f"UPDATE pessoa SET {', '.join(campos_p)} WHERE cpf = %(cpf_target)s;"
                cur.execute(sql_p, {**dados_pessoa, "cpf_target": cpf})

        if dados_educando:
            campos_e = [f"{k} = %({k})s" for k in dados_educando.keys()]
            if campos_e:
                sql_e = f"UPDATE educando SET {', '.join(campos_e)} WHERE cpf = %(cpf_target)s;"
                cur.execute(sql_e, {**dados_educando, "cpf_target": cpf})

    conn.commit()
    return True


def deletar_educando(conn, cpf: str) -> bool:
    """
    Deleta o educando e seus registros dependentes (doenças crônicas, responsabilidades e pessoa abstrata).
    """
    with conn.cursor() as cur:
        cur.execute("DELETE FROM educando_doenca_cronica WHERE educando_cpf = %s;", (cpf,))
        cur.execute("DELETE FROM responsabilidade WHERE educando_cpf = %s;", (cpf,))
        cur.execute("DELETE FROM educando WHERE cpf = %s;", (cpf,))
        cur.execute("DELETE FROM pessoa WHERE cpf = %s;", (cpf,))

    conn.commit()
    return True


# ==============================================================================
# 2. CRUD: RESPONSÁVEL
# ==============================================================================

def criar_responsavel(conn, dados_responsavel: Dict[str, Any]) -> str:
    """
    Insere um novo responsável no banco de dados.
    """
    sql = """
        INSERT INTO responsavel (
            cpf, nome, rg, profissao, tipo_trabalho, local_trabalho,
            telefone_trabalho, escolaridade
        ) VALUES (
            %(cpf)s, %(nome)s, %(rg)s, %(profissao)s, %(tipo_trabalho)s, %(local_trabalho)s,
            %(telefone_trabalho)s, %(escolaridade)s
        );
    """
    with conn.cursor() as cur:
        cur.execute(sql, dados_responsavel)
    conn.commit()
    return dados_responsavel["cpf"]


def buscar_responsavel_por_cpf(conn, cpf: str) -> str:
    """
    Busca responsável pelo CPF retornando JSON.
    """
    sql = "SELECT * FROM responsavel WHERE cpf = %s;"
    with conn.cursor() as cur:
        cur.execute(sql, (cpf,))
        res = cur.fetchone()
        return to_json(dict(res) if res else None)


def listar_responsaveis(conn) -> str:
    """
    Retorna lista de todos os responsáveis em JSON.
    """
    sql = "SELECT cpf, nome, profissao, telefone_trabalho FROM responsavel ORDER BY nome ASC;"
    with conn.cursor() as cur:
        cur.execute(sql)
        res = cur.fetchall()
        return to_json([dict(r) for r in res])


def atualizar_responsavel(conn, cpf: str, dados_responsavel: Dict[str, Any]) -> bool:
    """
    Atualiza dados de um responsável.
    """
    campos = [f"{k} = %({k})s" for k in dados_responsavel.keys()]
    if not campos:
        return False
    sql = f"UPDATE responsavel SET {', '.join(campos)} WHERE cpf = %(cpf_target)s;"
    with conn.cursor() as cur:
        cur.execute(sql, {**dados_responsavel, "cpf_target": cpf})
    conn.commit()
    return True


def deletar_responsavel(conn, cpf: str) -> bool:
    """
    Deleta o responsável e remove seus vínculos em 'responsabilidade'.
    """
    with conn.cursor() as cur:
        cur.execute("DELETE FROM responsabilidade WHERE responsavel_cpf = %s;", (cpf,))
        cur.execute("DELETE FROM responsavel WHERE cpf = %s;", (cpf,))
    conn.commit()
    return True


# ==============================================================================
# 3. CRUD: VÍNCULO EDUCANDO <-> RESPONSÁVEL (Tabela: responsabilidade)
# ==============================================================================

def vincular_responsavel(conn, educando_cpf: str, responsavel_cpf: str, vinculo: str) -> bool:
    """
    Vincula um responsável a um educando.
    """
    sql = """
        INSERT INTO responsabilidade (educando_cpf, responsavel_cpf, vinculo)
        VALUES (%s, %s, %s);
    """
    with conn.cursor() as cur:
        cur.execute(sql, (educando_cpf, responsavel_cpf, vinculo))
    conn.commit()
    return True


def listar_responsaveis_do_educando(conn, educando_cpf: str) -> str:
    """
    Retorna a lista de responsáveis associados a um educando específico em JSON.
    """
    sql = """
        SELECT 
            r.cpf AS responsavel_cpf,
            r.nome AS responsavel_nome,
            resp.vinculo,
            r.profissao,
            r.telefone_trabalho
        FROM responsabilidade resp
        INNER JOIN responsavel r ON resp.responsavel_cpf = r.cpf
        WHERE resp.educando_cpf = %s;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (educando_cpf,))
        res = cur.fetchall()
        return to_json([dict(r) for r in res])


def desvincular_responsavel(conn, educando_cpf: str, responsavel_cpf: str) -> bool:
    """
    Remove o vínculo entre educando e responsável.
    """
    sql = "DELETE FROM responsabilidade WHERE educando_cpf = %s AND responsavel_cpf = %s;"
    with conn.cursor() as cur:
        cur.execute(sql, (educando_cpf, responsavel_cpf))
    conn.commit()
    return True


# ==============================================================================
# 4. CRUD: DOENÇA CRÔNICA (Tabela: educando_doenca_cronica)
# ==============================================================================

def adicionar_doenca_cronica(
    conn, educando_cpf: str, nome_doenca: str, medicamento_continuo: str, observacoes: str
) -> int:
    """
    Adiciona um registro de doença crônica para um educando.
    """
    sql = """
        INSERT INTO educando_doenca_cronica (
            educando_cpf, nome_doenca, medicamento_continuo, observacoes
        ) VALUES (
            %s, %s, %s, %s
        ) RETURNING id;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (educando_cpf, nome_doenca, medicamento_continuo, observacoes))
        row = cur.fetchone()
        # Tratamento de chave de retorno no psycopg 3 vs psycopg 2
        doenca_id = row['id'] if isinstance(row, dict) else row[0]
    conn.commit()
    return doenca_id


def listar_doencas_cronicas(conn, educando_cpf: str) -> str:
    """
    Listar todas as doenças crônicas cadastradas para um educando em JSON.
    """
    sql = """
        SELECT id, educando_cpf, nome_doenca, medicamento_continuo, observacoes
        FROM educando_doenca_cronica
        WHERE educando_cpf = %s;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (educando_cpf,))
        res = cur.fetchall()
        return to_json([dict(r) for r in res])


def atualizar_doenca_cronica(conn, doenca_id: int, medicamento_continuo: str, observacoes: str) -> bool:
    """
    Atualiza dados do medicamento ou observações de uma doença crônica.
    """
    sql = """
        UPDATE educando_doenca_cronica
        SET medicamento_continuo = %s, observacoes = %s
        WHERE id = %s;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (medicamento_continuo, observacoes, doenca_id))
    conn.commit()
    return True


def deletar_doenca_cronica(conn, doenca_id: int) -> bool:
    """
    Remove um registro de doença crônica pelo ID.
    """
    sql = "DELETE FROM educando_doenca_cronica WHERE id = %s;"
    with conn.cursor() as cur:
        cur.execute(sql, (doenca_id,))
    conn.commit()
    return True


# ==============================================================================
# EXEMPLO DE USO / TESTE MANUAL
# ==============================================================================
if __name__ == "__main__":
    print("Módulo entidades/educando.py carregado com sucesso.")
