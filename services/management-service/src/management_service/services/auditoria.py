"""Leitura da tabela compartilhada de auditoria, sempre limitada à gestão."""

import json
import re
import unicodedata
from datetime import date
from decimal import Decimal
from typing import Any
from zoneinfo import ZoneInfo

from management_service.core.exceptions import ValidationError
from management_service.db.connection import get_cursor
from management_service.models.auditoria import AuditAction, AuditLogRecord
from management_service.schemas.auditoria import (
    AuditChange,
    AuditEntity,
    AuditEntry,
    AuditSearchResponse,
    AuditUser,
)

ACTIONS = tuple(action.value for action in AuditAction)
ENTITY_LABELS = {
    "pessoa": "Pessoa",
    "funcionario": "Funcionário",
    "educando": "Educando",
    "responsavel": "Responsável",
    "financiador": "Financiador",
    "projeto": "Projeto",
    "atividade": "Atividade",
    "participacao_pessoa_projeto": "Participação em projeto",
    "participacao_pessoa_atividade": "Participação em atividade",
    "responsabilidade": "Vínculo com responsável",
}
FIELD_LABELS = {
    "id": "Identificador",
    "cpf": "CPF",
    "cnpj": "CNPJ",
    "nome": "Nome",
    "titulo": "Título",
    "nascimento": "Data de nascimento",
    "raca": "Raça/cor",
    "estado_civil": "Estado civil",
    "sexo": "Sexo",
    "telefone_fixo": "Telefone fixo",
    "celular": "Celular",
    "email": "E-mail",
    "identidade_rg": "RG",
    "rg": "RG",
    "identidade_emissao": "Data de emissão do RG",
    "identidade_orgao": "Órgão emissor do RG",
    "pis": "PIS",
    "endereco_cep": "CEP",
    "endereco_bairro": "Bairro",
    "endereco_numero": "Número do endereço",
    "nome_pai": "Nome do pai",
    "nome_mae": "Nome da mãe",
    "escolaridade_nivel": "Nível de escolaridade",
    "escolaridade_instituicao": "Instituição de ensino",
    "escolaridade_curso": "Curso",
    "ctps": "CTPS",
    "situacao_socioeconomica": "Situação socioeconômica",
    "num_pessoas_familia": "Pessoas na família",
    "renda_familiar": "Renda familiar",
    "programa_transferencia": "Programa de transferência de renda",
    "tipo_moradia": "Tipo de moradia",
    "motivo_ingresso": "Motivo do ingresso",
    "status": "Situação",
    "ativo": "Ativo",
    "data_ingresso": "Data de ingresso",
    "observacoes": "Observações",
    "profissao": "Profissão",
    "tipo_trabalho": "Tipo de trabalho",
    "local_trabalho": "Local de trabalho",
    "telefone_trabalho": "Telefone do trabalho",
    "escolaridade": "Escolaridade",
    "representante": "Representante",
    "telefone": "Telefone",
    "data_inicio": "Data de início",
    "data_fim": "Data de término",
    "tipo": "Tipo",
    "financiador_cnpj": "CNPJ do financiador",
    "data_hora": "Data e hora",
    "projeto_id": "Projeto",
    "atividade_id": "Atividade",
    "pessoa_cpf": "CPF da pessoa",
    "presenca": "Presença",
    "educando_cpf": "CPF do educando",
    "responsavel_cpf": "CPF do responsável",
    "vinculo": "Vínculo",
    "total_participantes": "Total de participantes",
}
_FIELD_LABELS_BY_ENTITY = {
    ("funcionario", "tipo"): "Tipo de vínculo",
    ("projeto", "tipo"): "Tipo de projeto",
}
_LOCATION = ZoneInfo("America/Sao_Paulo")
_SELECT = """
    SELECT a.id, a.seq, a.domain, a.created_at, a.entity_type, a.entity_id, a.action,
           a.actor_id, a.actor_name, a.actor_email, a.description, a.reason,
           a.before::text AS before, a.after::text AS after,
           COALESCE((
               SELECT l.after IS NULL AND l.action = 'excluido'
               FROM audit_log AS l
               WHERE l.domain = a.domain
                 AND l.entity_type = a.entity_type AND l.entity_id = a.entity_id
               ORDER BY l.seq DESC LIMIT 1
           ), false) AS deleted
    FROM audit_log AS a
    WHERE a.domain = 'gestao'
"""


def _date(value: str, field: str) -> date | None:
    if not value:
        return None
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            raise ValueError("formato inválido")
        return date.fromisoformat(value)
    except ValueError as error:
        raise ValidationError(f'{field} inválido: "{value}". Use yyyy-mm-dd.', field=field) from error


def _normalize(value: str) -> str:
    return "".join(char for char in unicodedata.normalize("NFD", value.lower()) if not unicodedata.combining(char))


def _json_text(value: Any) -> str:
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, list):
        return "[" + ", ".join(_json_text(item) for item in value) + "]"
    if isinstance(value, dict):
        return "{" + ", ".join(
            f"{json.dumps(key, ensure_ascii=False)}: {_json_text(value[key])}" for key in sorted(value)
        ) + "}"
    return json.dumps(value, ensure_ascii=False)


def _text(value: Any) -> str | None:
    if value is None or value == "":
        return None
    return value if isinstance(value, str) else _json_text(value)


def _changes(before: dict[str, Any], after: dict[str, Any], entity_type: str) -> list[AuditChange]:
    changes = []
    for field in sorted((before.keys() | after.keys()) - {"created_at", "updated_at"}):
        old, new = _text(before.get(field)), _text(after.get(field))
        if old != new:
            label = _FIELD_LABELS_BY_ENTITY.get(
                (entity_type, field), FIELD_LABELS.get(field, field.replace("_", " ").capitalize()),
            )
            changes.append(AuditChange(field=field, label=label, from_=old, to=new))
    return changes


def _description(record: AuditLogRecord, before: dict[str, Any], after: dict[str, Any], label: str) -> str:
    if record.description:
        return record.description
    # Historical rows may predate the management description trigger. Resolve only
    # their recorded snapshots: current entity names would rewrite their history.
    for snapshot in (after, before):
        for field in ("nome", "titulo"):
            value = _text(snapshot.get(field))
            if value:
                return value
    return f"{label} {record.entity_id}" if record.entity_id else label


def _entry(row: dict[str, Any]) -> AuditEntry:
    record = AuditLogRecord.model_validate(row)
    before, after = record.before or {}, record.after or {}
    entity_type = record.entity_type
    label = ENTITY_LABELS.get(entity_type, entity_type.replace("_", " ").capitalize())
    return AuditEntry(
        id=record.seq,
        at=record.created_at.astimezone(_LOCATION).replace(microsecond=0),
        user=AuditUser(id=record.actor_id, name=record.actor_name or "", email=record.actor_email or ""),
        action=record.action,
        entity=AuditEntity(
            type=entity_type,
            label=label,
            id=record.entity_id,
            description=_description(record, before, after, label),
            deleted=row["deleted"],
        ),
        reason=record.reason,
        changes=_changes(before, after, entity_type),
    )


class AuditoriaService:
    @staticmethod
    def buscar(
        action: str = "", from_date: str = "", to_date: str = "", search: str = "",
        entity_type: str = "", entity_id: str = "",
    ) -> AuditSearchResponse:
        wanted = {value.strip() for value in action.split(",") if value.strip()}
        for value in sorted(wanted):
            if value not in ACTIONS:
                raise ValidationError(f'action inválido: "{value}". Use {", ".join(ACTIONS)}.', field="action")
        if entity_type and entity_type not in ENTITY_LABELS:
            raise ValidationError(
                f'entityType inválido: "{entity_type}". Use {", ".join(ENTITY_LABELS)}.', field="entityType",
            )
        start, end = _date(from_date, "from"), _date(to_date, "to")
        if start is not None and end is not None and start > end:
            raise ValidationError("from não pode ser posterior a to.", field="from")

        sql = _SELECT
        params: dict[str, date | str] = {}
        if start is not None:
            sql += " AND (a.created_at AT TIME ZONE 'America/Sao_Paulo')::date >= %(from)s"
            params["from"] = start
        if end is not None:
            sql += " AND (a.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= %(to)s"
            params["to"] = end
        if entity_type:
            sql += " AND a.entity_type = %(entity_type)s"
            params["entity_type"] = entity_type
        if entity_id:
            sql += " AND a.entity_id = %(entity_id)s"
            params["entity_id"] = entity_id
        sql += " ORDER BY a.created_at DESC, a.seq DESC;"
        with get_cursor(commit=False) as cur:
            cur.execute(sql, params or None)
            rows = cur.fetchall()

        entries = []
        totals = dict.fromkeys(ACTIONS, 0)
        query = _normalize(search.strip())
        for row in rows:
            entry = _entry(row)
            if entry.action == AuditAction.UPDATE and not entry.changes:
                continue
            text = " ".join((
                entry.entity.description, entry.entity.type, entry.entity.label,
                entry.entity.id or "", entry.user.name, entry.user.email,
            ))
            if query and query not in _normalize(text):
                continue
            totals[entry.action] = totals.get(entry.action, 0) + 1
            if not wanted or entry.action in wanted:
                entries.append(entry)
        return AuditSearchResponse(entries=entries, count=len(entries), totals=totals)
