"""Financiadores, projetos e participação de pessoas em projetos."""

from datetime import date
from typing import Literal

from pydantic import Field, model_validator

from management_service.schemas.base import CamelModel, Cnpj, Cpf

SituacaoProjeto = Literal["nao_iniciado", "em_andamento", "encerrado"]


class FinanciadorInput(CamelModel):
    """Corpo do PUT (o CNPJ vem no caminho)."""

    nome: str = Field(..., min_length=1, max_length=100)
    representante: str | None = Field(None, max_length=100)
    telefone: str | None = Field(None, max_length=20)
    endereco_cep: str | None = Field(None, max_length=10)
    endereco_bairro: str | None = Field(None, max_length=100)
    endereco_numero: str | None = Field(None, max_length=10)


class FinanciadorCreate(FinanciadorInput):
    """Corpo do POST."""

    cnpj: Cnpj


class FinanciadorResponse(CamelModel):
    cnpj: str
    nome: str
    representante: str | None = None
    telefone: str | None = None
    endereco_cep: str | None = None
    endereco_bairro: str | None = None
    endereco_numero: str | None = None


class ProjetoInput(CamelModel):
    """Corpo do POST e do PUT. `situacao` é calculada e não faz parte da entrada."""

    nome: str = Field(..., min_length=1, max_length=100)
    tipo: str | None = Field(None, max_length=50)
    data_inicio: date
    data_fim: date | None = None
    financiador_cnpj: Cnpj | None = None

    @model_validator(mode="after")
    def fim_depois_do_inicio(self) -> "ProjetoInput":
        if self.data_fim is not None and self.data_fim < self.data_inicio:
            raise ValueError("dataFim deve ser igual ou posterior a dataInicio")
        return self


class ProjetoResponse(CamelModel):
    id: int
    nome: str
    tipo: str | None = None
    data_inicio: date | None = None
    data_fim: date | None = None
    situacao: SituacaoProjeto
    financiador_cnpj: str | None = None
    financiador_nome: str | None = None
    total_participantes: int


# ---- Rotas auxiliares (/participacoes-projeto) ----


class ParticipacaoPessoaProjetoCreate(CamelModel):
    pessoa_cpf: Cpf
    projeto_id: int = Field(..., gt=0)


class ParticipacaoPessoaProjetoResponse(CamelModel):
    projeto_id: int
    cpf: str
    nome: str
    email: str | None = None
    celular: str | None = None
