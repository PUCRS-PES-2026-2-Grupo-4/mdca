from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AtividadeBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    titulo: str = Field(..., max_length=100)
    dataHora: datetime
    projetoId: int


class AtividadeCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    titulo: str = Field(..., max_length=100)
    dataHora: datetime
    projetoId: int


class AtividadeUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    titulo: str | None = Field(None, max_length=100)
    dataHora: datetime | None = None
    projetoId: int | None = None


class AtividadeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    atividadeId: int
    titulo: str
    dataHora: datetime
    projetoId: int
    projetoNome: str


class AtividadeSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    titulo: str
    dataHora: datetime
    projetoId: int
    projetoNome: str
    totalParticipantes: int
    totalPresentes: int


class ParticipacaoPessoaAtividadeCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pessoaCpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    atividadeId: int
    presenca: bool = False


class ParticipacaoPessoaAtividadeUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    presenca: bool


class ParticipacaoPessoaAtividadeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    atividadeId: int
    atividadeTitulo: str
    pessoaCpf: str
    pessoaNome: str
    presenca: bool
