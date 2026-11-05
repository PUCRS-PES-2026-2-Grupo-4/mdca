from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

TipoFuncionario = Literal["clt", "pj", "voluntario"]


class PessoaBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    nascimento: date | None = None
    raca: str | None = Field(None, max_length=50)
    estadoCivil: str | None = Field(None, max_length=50)
    nome: str = Field(..., max_length=100)
    sexo: str | None = Field(None, max_length=20)
    telefoneFixo: str | None = Field(None, max_length=20)
    celular: str | None = Field(None, max_length=20)
    email: EmailStr | None = None
    identidadeRg: str | None = Field(None, max_length=20)
    identidadeEmissao: date | None = None
    identidadeOrgao: str | None = Field(None, max_length=20)
    pis: str | None = Field(None, max_length=20)
    enderecoCep: str | None = Field(None, max_length=10)
    enderecoBairro: str | None = Field(None, max_length=100)
    enderecoNumero: str | None = Field(None, max_length=10)
    nomePai: str | None = Field(None, max_length=100)
    nomeMae: str | None = Field(None, max_length=100)
    escolaridade_nivel: str | None = Field(None, max_length=50)
    escolaridadeInstituicao: str | None = Field(None, max_length=100)
    escolaridadeCurso: str | None = Field(None, max_length=100)


class PessoaCreate(PessoaBase):
    pass


class PessoaUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nascimento: date | None = None
    raca: str | None = Field(None, max_length=50)
    estadoCivil: str | None = Field(None, max_length=50)
    nome: str | None = Field(None, max_length=100)
    sexo: str | None = Field(None, max_length=20)
    telefoneFixo: str | None = Field(None, max_length=20)
    celular: str | None = Field(None, max_length=20)
    email: EmailStr | None = None
    identidadeRg: str | None = Field(None, max_length=20)
    identidadeEmissao: date | None = None
    identidadeOrgao: str | None = Field(None, max_length=20)
    pis: str | None = Field(None, max_length=20)
    enderecoCep: str | None = Field(None, max_length=10)
    enderecoBairro: str | None = Field(None, max_length=100)
    enderecoNumero: str | None = Field(None, max_length=10)
    nomePai: str | None = Field(None, max_length=100)
    nomeMae: str | None = Field(None, max_length=100)
    escolaridadeNivel: str | None = Field(None, max_length=50)
    escolaridadeInstituicao: str | None = Field(None, max_length=100)
    escolaridadeCurso: str | None = Field(None, max_length=100)


class PessoaResponse(PessoaBase):
    
    nascimento: date | None = None
    raca: str 
    estadoCivil: str 
    nome: str 
    sexo: str 
    telefoneFixo: str 
    celular: str 
    email: EmailStr | None = None
    identidadeRg: str 
    identidadeEmissao: date | None = None
    identidadeOrgao: str 
    pis: str 
    enderecoCep: str 
    enderecoBairro: str 
    enderecoNumero: str 
    nomePai: str 
    nomeMae: str 
    escolaridadeNivel: str 
    escolaridadeInstituicao: str 
    escolaridadeCurso: str 


class PessoaListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    email: EmailStr | None = None
    celular: str | None = None
