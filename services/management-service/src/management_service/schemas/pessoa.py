from datetime import date

from pydantic import BaseModel, ConfigDict, EmailStr, Field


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


class FuncionarioBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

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
    estadoCivil: str | None = None
    sexo: str | None = None
    telefoneFixo: str | None = None
    celular: str | None = None
    email: EmailStr | None = None
    identidadeRg: str | None = None
    identidadeEmissao: date | None = None
    identidadeOrgao: str | None = None
    pis: str | None = None
    enderecoCep: str | None = None
    enderecoBairro: str | None = None
    enderecoNumero: str | None = None
    nomePai: str | None = None
    nomeMae: str | None = None
    escolaridade_nivel: str | None = None
    escolaridadeInstituicao: str | None = None
    escolaridadeCurso: str | None = None
    cnpj: str | None = None
    ctps: str | None = None


class FuncionarioListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    email: EmailStr | None = None
    celular: str | None = None
    escolaridadeNivel: str | None = None
    escolaridadeCurso: str | None = None
    ctps: str | None = None
    cnpj: str | None = None
