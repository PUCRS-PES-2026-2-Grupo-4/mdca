from datetime import date

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from management_service.schemas.pessoa import PessoaCreate, PessoaUpdate, PessoaResponse
from management_service.schemas.projeto import ParticipacaoProjetoResponse

class FuncionarioBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cnpj: str | None = Field(None, max_length=18)
    ctps: str | None = Field(None, max_length=30)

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

#Complemento
class FuncionarioSummary(PessoaResponse):
    cnpj: str | None = None
    ctps: str |None = None
    projetos: list[ParticipacaoProjetoResponse]

#Complemento
class EquipeMetrics(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    semProjeto: int
    clt: int
    pj: int

#GET /equipe/search
class EquipeListResponse(BaseModel):
    equipe: list[FuncionarioSummary]
    count: int
    page: int
    pageSize: int
    metrics: EquipeMetrics

#Complemento
class FuncionarioImput(PessoaCreate):
    model_config = ConfigDict(from_attributes=True)

    cnpj: str | None = Field(None, max_length=18)
    ctps: str | None = Field(None, max_length=30)

class FuncionarioCreate(FuncionarioImput):
    pass

class FuncionarioUpdate(FuncionarioImput):
    pass
