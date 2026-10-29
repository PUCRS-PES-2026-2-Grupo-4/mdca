from datetime import date

from pydantic import BaseModel, ConfigDict, Field


class FinanciadorBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cnpj: str = Field(..., pattern=r"^\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}$")
    representante: str | None = Field(None, max_length=100)
    telefone: str | None = Field(None, max_length=20)
    nome: str = Field(..., max_length=100)
    enderecoCep: str | None = Field(None, max_length=10)
    enderecoBairro: str | None = Field(None, max_length=100)
    enderecoNumero: str | None = Field(None, max_length=10)


class FinanciadorCreate(FinanciadorBase):
    pass


class FinanciadorUpdate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    representante: str | None = Field(None, max_length=100)
    telefone: str | None = Field(None, max_length=20)
    nome: str | None = Field(None, max_length=100)

    enderecoCep: str | None = Field(None, max_length=10)
    enderecoBairro: str | None = Field(None, max_length=100)
    enderecoNumero: str | None = Field(None, max_length=10)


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

    nome: str = Field(..., max_length=100)
    dataInicio: date
    dataFim: date | None = None
    tipo: str | None = Field(None, max_length=50)
    financiadorCnpj: str | None = Field(None, pattern=r"^\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}$")


#Complemento
class ProjetoImput(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nome: str | None = Field(None, max_length=100)
    tipo: str | None = Field(None, max_length=50)
    dataInicio: date | None = None
    dataFim: date | None = None
    financiadorCnpj: str | None = Field(None, pattern=r"^\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}$")
    participantes: list[str] = Field (..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")

#POST  /projetos
class ProjetoCreate(ProjetoImput):
    model_config = ConfigDict(from_attributes=True)
    
#PUT /projetos/{id}
class ProjetoUpdate(ProjetoImput):
    model_config = ConfigDict(from_attributes=True)

   

    
#Complemento
class ProjetoSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    tipo: str | None = None
    dataInicio: date
    dataFim: date | None = None
    situacao: str
    financiadorCnpj: str | None = None
    financiadorNome: str | None = None
    totalParticipantes: int
    totalAtividades: int

#GET /projetos/search
class ProjetoListResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    projetos: list[ProjetoSummary]
    count:int
    page: int
    pageSize: int
    metrics: ProjetoMetricsResponse

#GET /projetos/{id}
class ProjetoResponse(ProjetoSummary):
    model_config = ConfigDict(from_attributes=True)

    participantes:list[ParticipanteSummary] 

#Complemento
class ProjetoMetricsResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    emAndamento: int
    encerrados: int
    naoIniciados: int
    semFinanciador: int

#Complemento
class ParticipanteSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cpf: str
    nome: str
    papeis: list[str]


class ParticipacaoPessoaProjetoCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pessoaCpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    projetoId: int = Field(..., gt=0, strict=True)


class ParticipacaoPessoaProjetoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    projetoId: int
    cpf: str
    nome: str
    email: str | None = None
    celular: str | None = None

#Complemento
class ParticipacaoProjetoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    
    id: int
    nome: str

#Complemento
class ParticipacaoProjetoImput(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    
    id: int = Field(...,)
    nome: str = Field(..., max_length = 50)