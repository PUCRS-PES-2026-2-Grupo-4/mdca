from __future__ import annotations

from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from management_service.schemas.pessoa import PessoaCreate, PessoaUpdate


class EducandoBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    situacaoSocioeconomica: str | None = Field(None, max_length=40)
    numPessoasFamilia: int | None = None
    rendaFamiliar: Decimal | None = Field(None, ge=0)
    programaTransferencia: str | None = Field(None, max_length=100)
    tipoMoradia: str | None = Field(None, max_length=50)
    motivoIngresso: str | None = Field(None, max_length=255)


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
    enderecoCep: str | None = None
    enderecoBairro: str | None = None
    enderecoNumero: str | None = None
    nomeMae: str | None = None
    nomePai: str | None = None
    escolaridadeInstituicao: str | None = None
    situacaoSocioeconomica: str | None = None
    num_pessoasFamilia: int | None = None
    rendaFamiliar: Decimal | None = None
    programa_Transferencia: str | None = None
    tipoMoradia: str | None = None
    motivoIngresso: str | None = None


class EducandoListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    nascimento: date | None = None
    situacaoCocioeconomica: str | None = None
    rendaFamiliar: Decimal | None = None
    programaTransferencia: str | None = None


class ResponsavelBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    nome: str = Field(..., max_length=100)
    rg: str | None = Field(None, max_length=20)
    profissao: str | None = Field(None, max_length=100)
    tipoTrabalho: str | None = Field(None, max_length=100)
    localTrabalho: str | None = Field(None, max_length=100)
    telefoneTrabalho: str | None = Field(None, max_length=20)
    escolaridade: str | None = Field(None, max_length=100)


class ResponsavelCreate(ResponsavelBase):
    pass


class ResponsavelUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nome: str | None = Field(None, max_length=100)
    rg: str | None = Field(None, max_length=20)
    profissao: str | None = Field(None, max_length=100)
    tipoTrabalho: str | None = Field(None, max_length=100)
    localTrabalho: str | None = Field(None, max_length=100)
    telefoneTrabalho: str | None = Field(None, max_length=20)
    escolaridade: str | None = Field(None, max_length=100)


class ResponsavelResponse(ResponsavelBase):
    pass


class ResponsavelListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    profissao: str | None = None
    telefoneTrabalho: str | None = None


class ResponsabilidadeCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    educandoCpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    responsavelCpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    vinculo: str = Field(..., max_length=50)


class ResponsabilidadeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    educandoCpf: str
    responsavelCpf: str
    responsavelNome: str
    vinculo: str
    profissao: str | None = None
    telefoneTrabalho: str | None = None


class DoencaCronicaBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nomeDoenca: str = Field(..., max_length=100)
    medicamentoContinuo: str | None = Field(None, max_length=255)
    observacoes: str | None = None


class DoencaCronicaCreate(DoencaCronicaBase):
    educandoCpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")


class DoencaCronicaUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    medicamentoContinuo: str | None = Field(None, max_length=255)
    observacoes: str | None = None


class DoencaCronicaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    educandoCpf: str
    nomeDoenca: str
    medicamentoContinuo: str | None = None
    observacoes: str | None = None
