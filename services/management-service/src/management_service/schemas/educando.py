"""Educandos, responsáveis e o vínculo entre eles."""

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import Field

from management_service.schemas.base import CamelModel, Cpf, ProjetoRef
from management_service.schemas.pessoa import PessoaInput, PessoaResponse

StatusEducando = Literal["ativo", "inativo"]


class ResponsavelCampos(CamelModel):
    nome: str = Field(..., min_length=1, max_length=100)
    rg: str | None = Field(None, max_length=20)
    profissao: str | None = Field(None, max_length=100)
    tipo_trabalho: str | None = Field(None, max_length=100)
    local_trabalho: str | None = Field(None, max_length=100)
    telefone_trabalho: str | None = Field(None, max_length=20)
    escolaridade: str | None = Field(None, max_length=100)


# Colunas de `responsavel` além do CPF.
RESPONSAVEL_COLUNAS: tuple[str, ...] = tuple(ResponsavelCampos.model_fields)


class ResponsavelDoEducando(ResponsavelCampos):
    """Responsável dentro do `EducandoInput`: os dados dele e o vínculo com o educando."""

    cpf: Cpf
    vinculo: str | None = Field(None, max_length=50)


class EducandoInput(PessoaInput):
    """Corpo do PUT (o CPF vem no caminho)."""

    nascimento: date
    status: StatusEducando = "ativo"
    data_ingresso: date | None = None
    observacoes: str | None = None
    situacao_socioeconomica: str | None = Field(None, max_length=40)
    num_pessoas_familia: int | None = Field(None, ge=0)
    renda_familiar: Decimal | None = Field(None, ge=0, max_digits=10, decimal_places=2)
    programa_transferencia: str | None = Field(None, max_length=100)
    tipo_moradia: str | None = Field(None, max_length=50)
    motivo_ingresso: str | None = Field(None, max_length=255)
    responsaveis: list[ResponsavelDoEducando] = Field(default_factory=list)
    projeto_ids: list[int] = Field(default_factory=list)


class EducandoCreate(EducandoInput):
    """Corpo do POST."""

    cpf: Cpf


class ResponsavelResponse(CamelModel):
    cpf: str
    nome: str
    rg: str | None = None
    profissao: str | None = None
    tipo_trabalho: str | None = None
    local_trabalho: str | None = None
    telefone_trabalho: str | None = None
    escolaridade: str | None = None
    vinculo: str | None = None


class EducandoResponse(PessoaResponse):
    status: str
    data_ingresso: date | None = None
    observacoes: str | None = None
    situacao_socioeconomica: str | None = None
    num_pessoas_familia: int | None = None
    renda_familiar: Decimal | None = None
    programa_transferencia: str | None = None
    tipo_moradia: str | None = None
    motivo_ingresso: str | None = None
    responsaveis: list[ResponsavelResponse] = Field(default_factory=list)
    projetos: list[ProjetoRef] = Field(default_factory=list)


# ---- Rotas auxiliares (/responsaveis, /responsabilidades) ----


class ResponsavelCreate(ResponsavelCampos):
    cpf: Cpf


class ResponsavelUpdate(CamelModel):
    """PATCH: só os campos enviados mudam."""

    nome: str | None = Field(None, min_length=1, max_length=100)
    rg: str | None = Field(None, max_length=20)
    profissao: str | None = Field(None, max_length=100)
    tipo_trabalho: str | None = Field(None, max_length=100)
    local_trabalho: str | None = Field(None, max_length=100)
    telefone_trabalho: str | None = Field(None, max_length=20)
    escolaridade: str | None = Field(None, max_length=100)


class ResponsabilidadeCreate(CamelModel):
    educando_cpf: Cpf
    responsavel_cpf: Cpf
    vinculo: str = Field(..., max_length=50)


class ResponsabilidadeResponse(CamelModel):
    educando_cpf: str
    responsavel_cpf: str
    responsavel_nome: str
    vinculo: str | None = None
    profissao: str | None = None
    telefone_trabalho: str | None = None
