from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AtividadeBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    titulo: str = Field(..., max_length=100)
    data_hora: datetime
    projeto_id: int


class AtividadeCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    titulo: str = Field(..., max_length=100)
    data_hora: datetime
    projeto_id: int


class AtividadeUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    titulo: str | None = Field(None, max_length=100)
    data_hora: datetime | None = None
    projeto_id: int | None = None


class AtividadeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    atividade_id: int
    titulo: str
    data_hora: datetime
    projeto_id: int
    projeto_nome: str


class AtividadeListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    titulo: str
    data_hora: datetime


class ParticipacaoPessoaAtividadeCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pessoa_cpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    atividade_id: int
    presenca: bool = False


class ParticipacaoPessoaAtividadeUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    presenca: bool


class ParticipacaoPessoaAtividadeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    atividade_id: int
    atividade_titulo: str
    pessoa_cpf: str
    pessoa_nome: str
    presenca: bool
