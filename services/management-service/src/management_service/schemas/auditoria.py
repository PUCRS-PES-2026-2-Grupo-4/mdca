"""Contrato de consulta da auditoria da gestão, baseado no financeiro."""

from datetime import datetime
from typing import Literal

from pydantic import Field

from management_service.models.auditoria import AuditAction
from management_service.schemas.base import CamelModel


class AuditUser(CamelModel):
    id: int | None
    name: str
    email: str


class AuditEntity(CamelModel):
    domain: Literal["gestao"] = "gestao"
    type: str
    label: str
    id: str | None
    description: str
    deleted: bool


class AuditChange(CamelModel):
    field: str
    label: str
    from_: str | None = Field(alias="from")
    to: str | None


class AuditEntry(CamelModel):
    id: int
    at: datetime
    user: AuditUser
    action: AuditAction
    entity: AuditEntity
    reason: str | None
    changes: list[AuditChange]


class AuditSearchResponse(CamelModel):
    entries: list[AuditEntry]
    count: int
    totals: dict[AuditAction, int]
