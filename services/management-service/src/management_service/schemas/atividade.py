"""Atividades e participação de pessoas em atividades."""

from datetime import UTC, datetime

from pydantic import Field, field_validator

from management_service.schemas.base import CamelModel, Cpf


class AtividadeInput(CamelModel):
    """Corpo do POST e do PUT. Sem `projetoId` (ou com `null`), a atividade é avulsa."""

    titulo: str = Field(..., min_length=1, max_length=100)
    data_hora: datetime
    projeto_id: int | None = None

    @field_validator("data_hora")
    @classmethod
    def em_utc(cls, valor: datetime) -> datetime:
        # A coluna é TIMESTAMP sem fuso: guardamos em UTC.
        if valor.tzinfo is not None:
            valor = valor.astimezone(UTC).replace(tzinfo=None)
        return valor


class AtividadeResponse(CamelModel):
    id: int
    titulo: str
    data_hora: datetime
    projeto_id: int | None = None
    projeto_nome: str | None = None
    total_participantes: int
    total_presentes: int

    @field_validator("data_hora")
    @classmethod
    def marcar_utc(cls, valor: datetime) -> datetime:
        # O banco devolve sem fuso; o valor está em UTC e sai com "Z".
        return valor.replace(tzinfo=UTC) if valor.tzinfo is None else valor


# ---- Rotas auxiliares (/participacoes-atividade) ----


class ParticipacaoPessoaAtividadeCreate(CamelModel):
    pessoa_cpf: Cpf
    atividade_id: int
    presenca: bool | None = None


class ParticipacaoPessoaAtividadeResponse(CamelModel):
    atividade_id: int
    atividade_titulo: str
    pessoa_cpf: str
    pessoa_nome: str
    presenca: bool | None = None
