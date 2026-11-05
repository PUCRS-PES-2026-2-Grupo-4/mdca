from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from management_service.schemas.pessoa import PessoaCreate, PessoaUpdate

StatusEducando = Literal["ativo", "inativo"]


class EducandoBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: StatusEducando = "ativo"
    data_ingresso: date | None = None
    observacoes: str | None = None
    situacao_socioeconomica: str | None = Field(None, max_length=40)
    num_pessoas_familia: int | None = None
    renda_familiar: Decimal | None = Field(None, ge=0)
    programa_transferencia: str | None = Field(None, max_length=100)
    tipo_moradia: str | None = Field(None, max_length=50)
    motivo_ingresso: str | None = Field(None, max_length=255)


class EducandoCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pessoa: PessoaCreate
    educando: EducandoBase


class EducandoUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pessoa: PessoaUpdate | None = None
    educando: EducandoBase | None = None


class EducandoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    nascimento: date | None = None
    raca: str | None = None
    sexo: str | None = None
    celular: str | None = None
    email: EmailStr | None = None
    endereco_cep: str | None = None
    endereco_bairro: str | None = None
    endereco_numero: str | None = None
    nome_mae: str | None = None
    nome_pai: str | None = None
    escolaridade_instituicao: str | None = None
    status: StatusEducando
    data_ingresso: date | None = None
    observacoes: str | None = None
    situacao_socioeconomica: str | None = None
    num_pessoas_familia: int | None = None
    renda_familiar: Decimal | None = None
    programa_transferencia: str | None = None
    tipo_moradia: str | None = None
    motivo_ingresso: str | None = None


class EducandoListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    nascimento: date | None = None
    status: StatusEducando
    data_ingresso: date | None = None
    situacao_socioeconomica: str | None = None
    renda_familiar: Decimal | None = None
    programa_transferencia: str | None = None


class ResponsavelBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    nome: str = Field(..., max_length=100)
    rg: str | None = Field(None, max_length=20)
    profissao: str | None = Field(None, max_length=100)
    tipo_trabalho: str | None = Field(None, max_length=100)
    local_trabalho: str | None = Field(None, max_length=100)
    telefone_trabalho: str | None = Field(None, max_length=20)
    escolaridade: str | None = Field(None, max_length=100)


class ResponsavelCreate(ResponsavelBase):
    pass


class ResponsavelUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nome: str | None = Field(None, max_length=100)
    rg: str | None = Field(None, max_length=20)
    profissao: str | None = Field(None, max_length=100)
    tipo_trabalho: str | None = Field(None, max_length=100)
    local_trabalho: str | None = Field(None, max_length=100)
    telefone_trabalho: str | None = Field(None, max_length=20)
    escolaridade: str | None = Field(None, max_length=100)


class ResponsavelResponse(ResponsavelBase):
    pass


class ResponsavelListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    profissao: str | None = None
    telefone_trabalho: str | None = None


class ResponsabilidadeCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    educando_cpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    responsavel_cpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    vinculo: str = Field(..., max_length=50)


class ResponsabilidadeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    educando_cpf: str
    responsavel_cpf: str
    responsavel_nome: str
    vinculo: str
    profissao: str | None = None
    telefone_trabalho: str | None = None
