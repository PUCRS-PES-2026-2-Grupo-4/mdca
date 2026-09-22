"""
CRUD para a entidade Funcionario.

Regra de Negócio:
'pessoa' é uma entidade abstrata e não é instanciada isoladamente.
Toda operação de criação, atualização ou exclusão de Funcionário manipula a tabela 'pessoa'
e a tabela 'funcionario' de forma atômica em uma mesma transação.
"""

from typing import Dict, Any, List, Optional
import sys
import os

# Adiciona o diretório raiz do serviço ao sys.path para import do pacote database
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from database.db import get_connection, to_json


# ==============================================================================
# 1. CREATE (Criar Funcionário)
# ==============================================================================
def criar_funcionario(conn, dados_pessoa: Dict[str, Any], dados_funcionario: Dict[str, Any]) -> str:
    """
    Insere um novo funcionário no banco de dados.
    Cria primeiro o registro na entidade abstrata 'pessoa' e depois na tabela 'funcionario'.
    
    :param conn: Conexão psycopg com o banco de dados.
    :param dados_pessoa: Dicionário contendo os atributos de 'pessoa'.
    :param dados_funcionario: Dicionário contendo os atributos específicos de 'funcionario'.
    :return: CPF do funcionário cadastrado.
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

    sql_funcionario = """
        INSERT INTO funcionario (
            cpf, cnpj, ctps
        ) VALUES (
            %(cpf)s, %(cnpj)s, %(ctps)s
        );
    """

    dados_funcionario_comp = {
        "cpf": cpf,
        "cnpj": dados_funcionario.get("cnpj"),
        "ctps": dados_funcionario.get("ctps")
    }

    with conn.cursor() as cur:
        # Transação atômica
        cur.execute(sql_pessoa, dados_pessoa)
        cur.execute(sql_funcionario, dados_funcionario_comp)
    
    conn.commit()
    return cpf


# ==============================================================================
# 2. READ (Consultar Funcionário)
# ==============================================================================
def buscar_funcionario_por_cpf(conn, cpf: str) -> str:
    """
    Busca um funcionário pelo CPF fazendo JOIN com a entidade abstrata 'pessoa' 
    e retorna o resultado em formato JSON.
    """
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
            f.cnpj,
            f.ctps
        FROM funcionario f
        INNER JOIN pessoa p ON f.cpf = p.cpf
        WHERE f.cpf = %s;
    """
    with conn.cursor() as cur:
        cur.execute(sql, (cpf,))
        resultado = cur.fetchone()
        return to_json(dict(resultado) if resultado else None)


def listar_funcionarios(conn) -> str:
    """
    Retorna a lista completa de funcionários cadastrados com seus dados pessoais e profissionais
    em formato JSON.
    """
    sql = """
        SELECT 
            f.cpf,
            p.nome,
            p.email,
            p.celular,
            p.escolaridade_nivel,
            p.escolaridade_curso,
            f.ctps,
            f.cnpj
        FROM funcionario f
        INNER JOIN pessoa p ON f.cpf = p.cpf
        ORDER BY p.nome ASC;
    """
    with conn.cursor() as cur:
        cur.execute(sql)
        resultados = cur.fetchall()
        return to_json([dict(r) for r in resultados])


# ==============================================================================
# 3. UPDATE (Atualizar Funcionário)
# ==============================================================================
def atualizar_funcionario(
    conn, 
    cpf: str, 
    dados_pessoa: Optional[Dict[str, Any]] = None, 
    dados_funcionario: Optional[Dict[str, Any]] = None
) -> bool:
    """
    Atualiza os dados de um funcionário.
    Atualiza a tabela 'pessoa' e/ou a tabela 'funcionario' em uma transação atômica.
    """
    with conn.cursor() as cur:
        if dados_pessoa:
            campos_pessoa = [f"{chave} = %({chave})s" for chave in dados_pessoa.keys()]
            if campos_pessoa:
                sql_pessoa = f"UPDATE pessoa SET {', '.join(campos_pessoa)} WHERE cpf = %(cpf_target)s;"
                params_pessoa = {**dados_pessoa, "cpf_target": cpf}
                cur.execute(sql_pessoa, params_pessoa)

        if dados_funcionario:
            campos_func = [f"{chave} = %({chave})s" for chave in dados_funcionario.keys()]
            if campos_func:
                sql_func = f"UPDATE funcionario SET {', '.join(campos_func)} WHERE cpf = %(cpf_target)s;"
                params_func = {**dados_funcionario, "cpf_target": cpf}
                cur.execute(sql_func, params_func)

    conn.commit()
    return True


# ==============================================================================
# 4. DELETE (Deletar Funcionário)
# ==============================================================================
def deletar_funcionario(conn, cpf: str) -> bool:
    """
    Deleta um funcionário e seu registro na entidade abstrata 'pessoa'.
    Primeiro remove da tabela 'funcionario' para respeitar a chave estrangeira,
    e em seguida da tabela 'pessoa'.
    """
    sql_func = "DELETE FROM funcionario WHERE cpf = %s;"
    sql_pessoa = "DELETE FROM pessoa WHERE cpf = %s;"

    with conn.cursor() as cur:
        cur.execute(sql_func, (cpf,))
        cur.execute(sql_pessoa, (cpf,))

    conn.commit()
    return True


# ==============================================================================
# EXEMPLO DE USO / TESTE MANUAL
# ==============================================================================
if __name__ == "__main__":
    print("Módulo entidades/funcionario.py carregado com sucesso.")
    print("Para rodar o CRUD com o banco de dados Postgres ligado:")
    print("1. Inicie o container docker da aplicação/banco.")
    print("2. Chame get_connection() e passe para as funções deste módulo.")
