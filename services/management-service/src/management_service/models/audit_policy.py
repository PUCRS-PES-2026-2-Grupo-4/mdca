"""Metadados explícitos das tabelas auditadas da gestão.

Novas colunas não são auditadas automaticamente. Alterar a política exige uma
nova migração que instale a mesma seleção no PostgreSQL. Migrações são imutáveis.
"""

from dataclasses import dataclass
from types import MappingProxyType


@dataclass(frozen=True)
class AuditTablePolicy:
    key_columns: tuple[str, ...]
    tracked_columns: tuple[str, ...]


AUDIT_POLICIES = MappingProxyType({
    "pessoa": AuditTablePolicy(("cpf",), (
        "cpf", "nascimento", "raca", "estado_civil", "nome", "sexo", "telefone_fixo",
        "celular", "email", "identidade_rg", "identidade_emissao", "identidade_orgao",
        "pis", "endereco_cep", "endereco_bairro", "endereco_numero", "nome_pai", "nome_mae",
        "escolaridade_nivel", "escolaridade_instituicao", "escolaridade_curso",
    )),
    "funcionario": AuditTablePolicy(("cpf",), ("cpf", "cnpj", "ctps", "tipo")),
    "educando": AuditTablePolicy(("cpf",), (
        "cpf", "situacao_socioeconomica", "num_pessoas_familia", "renda_familiar",
        "programa_transferencia", "tipo_moradia", "motivo_ingresso", "status",
        "data_ingresso", "observacoes",
    )),
    "responsavel": AuditTablePolicy(("cpf",), (
        "cpf", "nome", "rg", "profissao", "tipo_trabalho", "local_trabalho",
        "telefone_trabalho", "escolaridade",
    )),
    "financiador": AuditTablePolicy(("cnpj",), (
        "cnpj", "representante", "telefone", "nome", "endereco_cep",
        "endereco_bairro", "endereco_numero",
    )),
    "projeto": AuditTablePolicy(("id",), (
        "id", "nome", "data_inicio", "data_fim", "tipo", "financiador_cnpj",
    )),
    "atividade": AuditTablePolicy(("id",), ("id", "titulo", "data_hora", "projeto_id")),
    "participacao_pessoa_projeto": AuditTablePolicy(
        ("pessoa_cpf", "projeto_id"), ("pessoa_cpf", "projeto_id"),
    ),
    "participacao_pessoa_atividade": AuditTablePolicy(
        ("pessoa_cpf", "atividade_id"), ("pessoa_cpf", "atividade_id", "presenca"),
    ),
    "responsabilidade": AuditTablePolicy(
        ("educando_cpf", "responsavel_cpf"), ("educando_cpf", "responsavel_cpf", "vinculo"),
    ),
})
