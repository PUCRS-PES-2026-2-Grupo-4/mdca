from datetime import date

from pydantic import BaseModel, ConfigDict, Field


class FinanciadorBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cnpj: str = Field(..., pattern=r"^\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}$")
    representante: str | None = Field(None, max_length=100)
    telefone: str | None = Field(None, max_length=20)
    nome: str = Field(..., max_length=100)
    endereco_cep: str | None = Field(None, max_length=10)
    endereco_bairro: str | None = Field(None, max_length=100)
    endereco_numero: str | None = Field(None, max_length=10)


class FinanciadorCreate(FinanciadorBase):
    pass


class FinanciadorUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    representante: str | None = Field(None, max_length=100)
    telefone: str | None = Field(None, max_length=20)
    nome: str | None = Field(None, max_length=100)
    endereco_cep: str | None = Field(None, max_length=10)
    endereco_bairro: str | None = Field(None, max_length=100)
    endereco_numero: str | None = Field(None, max_length=10)


class FinanciadorResponse(FinanciadorBase):
    pass


class FinanciadorListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cnpj: str
    nome: str
    representante: str | None = None
    telefone: str | None = None


class ProjetoBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str = Field(..., max_length=100)
    data_inicio: date
    data_fim: date | None = None
    tipo: str | None = Field(None, max_length=50)
    financiador_cnpj: str | None = Field(None, pattern=r"^\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}$")


class ProjetoCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str = Field(..., max_length=100)
    data_inicio: date
    data_fim: date | None = None
    tipo: str | None = Field(None, max_length=50)
    financiador_cnpj: str | None = Field(None, pattern=r"^\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}$")


class ProjetoUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nome: str | None = Field(None, max_length=100)
    data_inicio: date | None = None
    data_fim: date | None = None
    tipo: str | None = Field(None, max_length=50)
    financiador_cnpj: str | None = Field(None, pattern=r"^\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}$")


class ProjetoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    data_inicio: date
    data_fim: date | None = None
    tipo: str | None = None
    financiador_cnpj: str | None = None
    financiador_nome: str | None = None
    financiador_representante: str | None = None


class ProjetoListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    tipo: str | None = None
    data_inicio: date
    data_fim: date | None = None
    financiador_nome: str | None = None


class ParticipacaoPessoaProjetoCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pessoa_cpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    projeto_id: int


class ParticipacaoPessoaProjetoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    projeto_id: int
    cpf: str
    nome: str
    email: str | None = None
    celular: str | None = None
