from __future__ import annotations

from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from management_service.schemas.pessoa import PessoaCreate, PessoaUpdate, PessoaResponse
from management_service.schemas.projeto import ParticipacaoProjetoResponse, ParticipacaoProjetoImput


class EducandoBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    situacaoSocioeconomica: str | None = Field(None, max_length=40)
    numPessoasFamilia: int | None = None
    rendaFamiliar: Decimal | None = Field(None, ge=0)
    programaTransferencia: str | None = Field(None, max_length=100)
    tipoMoradia: str | None = Field(None, max_length=50)
    motivoIngresso: str | None = Field(None, max_length=255)

#Complemento
class EducandoImput(PessoaCreate):
    model_config = ConfigDict(from_attributes=True)

    situacaoSocioeconomica: str | None = Field(None, max_length=40)
    numPessoaFamilia: int | None = None
    rendaFamiliar: Decimal | None = Field(None, ge=0)
    programaTransferencia: str | None = Field(None, max_length=100)
    tipoMoradia: str | None = Field(None, max_length=50)
    motivoIngresso: str | None = Field(None, max_length=255)
    doencasCronicas: list[DoencaCronicaBase]
    responsaveis: list[ResponsavelBase]
    projetos: list[ParticipacaoProjetoImput]


#POST /educandos/{cpf}
class EducandoCreate(EducandoImput):
    model_config = ConfigDict(from_attributes=True)
    
#PUT /educandos/{cpf}
class EducandoUpdate(EducandoImput):
    model_config = ConfigDict(from_attributes=True)


#Complemento
class EducandoSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    celular: str | None = None
    enderecoBairo: str
    nascimento: date | None = None
    situacaoSocioeconomica: str | None = None
    totalProjetos: int
    temDoencaCronica: bool

#GET /educandos/{cpf}
class EducandoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    PessoaResponse
    situacaoSocioeconomica: str
    numPessoaFamilia: int
    rendaFamiliar: Decimal
    programaTransferencia: str
    tipoMoradia: str
    motivoIngresso: str
    doencasCronicas: list[DoencaCronicaResponse]
    responsaveis: list[ResponsavelListResponse]
    projetos: list[ParticipacaoProjetoResponse]

#Complemento
class EducandoMetricsResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    comDoencaCronica: int
    semProjeto: int
    idadeMedia: Decimal

#GET /educandos/search
class EducandoListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    educandos: list[EducandoSummary]
    count: int
    page: int
    pageSize: int
    metrics: EducandoMetricsResponse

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
    vinculo: str | None = Field(None, max_length=40)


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
    rg: str
    profissao: str | None = None
    tipoTrabalho: str
    localTrabalho: str
    telefoneTrabalho: str 
    telefoneTrabalho: str | None = None
    escolaridade: str
    vinculo: str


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

    id: int = Field(..., nao sei) #menor ideia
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
    nomeDoenca: str
    medicamentoContinuo: str | None = None
    observacoes: str | None = None
