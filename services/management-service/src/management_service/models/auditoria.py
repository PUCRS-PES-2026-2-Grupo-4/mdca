"""Representação da tabela audit_log, sem ORM e sem campos de apresentação."""

import json
from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, field_validator


class AuditAction(StrEnum):
    # Nomes de operações no código; valores persistidos compatíveis com financeiro.
    CREATE = "criado"
    UPDATE = "editado"
    CANCEL = "cancelado"
    REACTIVATE = "reativado"
    DELETE = "excluido"
    RESTORE = "restaurado"
    PAY = "pago"


class AuditLogRecord(BaseModel):
    """Uma linha persistida; id é UUID e seq é o identificador público da API.

    Snapshots mantêm campos históricos, mesmo que a política atual tenha mudado.
    A seleção de campos novos é aplicada pelo trigger na escrita, não na leitura.
    """

    model_config = ConfigDict(frozen=True)

    id: UUID
    seq: int
    domain: Literal["gestao"]
    entity_type: str
    entity_id: str | None
    action: AuditAction
    actor_id: int | None
    actor_name: str | None
    actor_email: str | None
    description: str | None
    reason: str | None
    before: dict[str, Any] | None
    after: dict[str, Any] | None
    created_at: datetime

    @field_validator("before", "after", mode="before")
    @classmethod
    def parse_snapshot(cls, value: Any) -> Any:
        # SQL lê JSONB como texto para não perder precisão de valores NUMERIC.
        return json.loads(value, parse_float=Decimal) if isinstance(value, str) else value
