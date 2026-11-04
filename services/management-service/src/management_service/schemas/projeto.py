from datetime import date

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

class CamelBaseModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,  # Permite instanciar usando tanto snake_case quanto camelCase
        from_attributes=True,   # Essencial para ler direto do ORM (SQLAlchemy/SQLModel)
    )


class FinanciadorBase(CamelBaseModel):
    

    cnpj: str = Field(..., pattern=r"^\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}$")
    representante: str | None = Field(None, max_length=100)
    telefone: str | None = Field(None, max_length=20)
    nome: str = Field(..., max_length=100)
    endereco_cep: str | None = Field(None, max_length=10)
    endereco_bairro: str | None = Field(None, max_length=100)
    endereco_numero: str | None = Field(None, max_length=10)


class FinanciadorCreate(FinanciadorBase):
    pass


class FinanciadorUpdate(CamelBaseModel):
    

    representante: str | None = Field(None, max_length=100)
    telefone: str | None = Field(None, max_length=20)
    nome: str | None = Field(None, max_length=100)

    endereco_cep: str | None = Field(None, max_length=10)
    endereco_bairro: str | None = Field(None, max_length=100)
    endereco_numero: str | None = Field(None, max_length=10)


class FinanciadorResponse(FinanciadorBase):
    pass


class FinanciadorListResponse(CamelBaseModel):
    

    cnpj: str
    nome: str
    representante: str | None = None
    telefone: str | None = None


class ProjetoBase(CamelBaseModel):
    

    nome: str = Field(..., max_length=100)
    data_inicio: date
    data_fim: date | None = None
    tipo: str | None = Field(None, max_length=50)
    financiador_cnpj: str | None = Field(None, pattern=r"^\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}$")

# Schema para capturar os query parameters
class ProjetoFiltros(CamelBaseModel):
    nome: str | None = None
    tipo: str | None = None
    data_inicio_min: date | None = None
    data_fim_max: date | None = None
    financiador_id: int | None = None

#Complemento
class ProjetoImput(CamelBaseModel):
    

    nome: str = Field(None, max_length=100)
    tipo: str | None = Field(None, max_length=50)
    data_inicio: date | None = None
    data_fim: date | None = None
    financiador_cnpj: str | None = Field(None, pattern=r"^\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}$")

#POST  /projetos
class ProjetoCreate(ProjetoImput):
    pass
    
#PUT /projetos/{id}
class ProjetoUpdate(ProjetoImput):
    pass

   

    
#Complemento
class ProjetoSummary(CamelBaseModel):
    

    id: int
    nome: str
    tipo: str | None = None
    data_inicio: date
    data_fim: date | None = None
    financiador_cnpj: str | None = None
    total_participantes: int

#Complemento
class ProjetoMetricsResponse(CamelBaseModel):
    

    em_andamento: int
    encerrados: int
    nao_iniciados: int
    sem_financiador: int

#GET /projetos/search
class ProjetoListResponse(CamelBaseModel):
    

    projetos: list[ProjetoSummary]
    count:int
    page: int
    page_size: int
    metrics: ProjetoMetricsResponse

#GET /projetos/{id}
class ProjetoResponse(ProjetoSummary):
    pass

#Complemento
class ParticipanteSummary(CamelBaseModel):
    

    cpf: str
    nome: str
    papeis: list[str]


class ParticipacaoPessoaProjetoCreate(CamelBaseModel):
    

    pessoa_cpf: str = Field(..., pattern=r"^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$")
    projeto_id: int = Field(..., gt=0, strict=True)


class ParticipacaoPessoaProjetoResponse(CamelBaseModel):
    

    projeto_id: int
    cpf: str
    nome: str
    email: str | None = None
    celular: str | None = None

#Complemento
class ParticipacaoProjetoResponse(CamelBaseModel):
    
    
    id: int
    nome: str

#Complemento
class ParticipacaoProjetoImput(CamelBaseModel):
    
    
    id: int = Field(...,)
    nome: str = Field(..., max_length = 50)