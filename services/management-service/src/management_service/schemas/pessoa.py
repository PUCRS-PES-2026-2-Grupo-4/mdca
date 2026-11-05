from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

TipoFuncionario = Literal["clt", "pj", "voluntario"]


class PessoaBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    nascimento: date | None = None
    raca: str | None = Field(None, max_length=50)
    estado_civil: str | None = Field(None, max_length=50)
    nome: str = Field(..., max_length=100)
    sexo: str | None = Field(None, max_length=20)
    telefone_fixo: str | None = Field(None, max_length=20)
    celular: str | None = Field(None, max_length=20)
    email: EmailStr | None = None
    identidade_rg: str | None = Field(None, max_length=20)
    identidade_emissao: date | None = None
    identidade_orgao: str | None = Field(None, max_length=20)
    pis: str | None = Field(None, max_length=20)
    endereco_cep: str | None = Field(None, max_length=10)
    endereco_bairro: str | None = Field(None, max_length=100)
    endereco_numero: str | None = Field(None, max_length=10)
    nome_pai: str | None = Field(None, max_length=100)
    nome_mae: str | None = Field(None, max_length=100)
    escolaridade_nivel: str | None = Field(None, max_length=50)
    escolaridade_instituicao: str | None = Field(None, max_length=100)
    escolaridade_curso: str | None = Field(None, max_length=100)


class PessoaCreate(PessoaBase):
    pass


class PessoaUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nascimento: date | None = None
    raca: str | None = Field(None, max_length=50)
    estado_civil: str | None = Field(None, max_length=50)
    nome: str | None = Field(None, max_length=100)
    sexo: str | None = Field(None, max_length=20)
    telefone_fixo: str | None = Field(None, max_length=20)
    celular: str | None = Field(None, max_length=20)
    email: EmailStr | None = None
    identidade_rg: str | None = Field(None, max_length=20)
    identidade_emissao: date | None = None
    identidade_orgao: str | None = Field(None, max_length=20)
    pis: str | None = Field(None, max_length=20)
    endereco_cep: str | None = Field(None, max_length=10)
    endereco_bairro: str | None = Field(None, max_length=100)
    endereco_numero: str | None = Field(None, max_length=10)
    nome_pai: str | None = Field(None, max_length=100)
    nome_mae: str | None = Field(None, max_length=100)
    escolaridade_nivel: str | None = Field(None, max_length=50)
    escolaridade_instituicao: str | None = Field(None, max_length=100)
    escolaridade_curso: str | None = Field(None, max_length=100)


class PessoaResponse(PessoaBase):
    pass


class PessoaListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    email: EmailStr | None = None
    celular: str | None = None


class FuncionarioBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    tipo: TipoFuncionario | None = None
    cnpj: str | None = Field(None, max_length=18)
    ctps: str | None = Field(None, max_length=30)


class FuncionarioCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pessoa: PessoaCreate
    funcionario: FuncionarioBase


class FuncionarioUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pessoa: PessoaUpdate | None = None
    funcionario: FuncionarioBase | None = None


class FuncionarioResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    nascimento: date | None = None
    raca: str | None = None
    estado_civil: str | None = None
    sexo: str | None = None
    telefone_fixo: str | None = None
    celular: str | None = None
    email: EmailStr | None = None
    identidade_rg: str | None = None
    identidade_emissao: date | None = None
    identidade_orgao: str | None = None
    pis: str | None = None
    endereco_cep: str | None = None
    endereco_bairro: str | None = None
    endereco_numero: str | None = None
    nome_pai: str | None = None
    nome_mae: str | None = None
    escolaridade_nivel: str | None = None
    escolaridade_instituicao: str | None = None
    escolaridade_curso: str | None = None
    tipo: TipoFuncionario | None = None
    cnpj: str | None = None
    ctps: str | None = None


class FuncionarioListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    email: EmailStr | None = None
    celular: str | None = None
    escolaridade_nivel: str | None = None
    escolaridade_curso: str | None = None
    tipo: TipoFuncionario | None = None
    ctps: str | None = None
    cnpj: str | None = None
