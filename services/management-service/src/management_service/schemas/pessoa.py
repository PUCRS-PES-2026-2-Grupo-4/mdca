"""Campos de `pessoa`, comuns a educando e funcionário."""

from datetime import date

from pydantic import EmailStr, Field

from management_service.schemas.base import CamelModel


class PessoaInput(CamelModel):
    """Campos editáveis de `pessoa`. O CPF fica de fora: vem no corpo do POST ou no caminho do PUT."""

    nome: str = Field(..., min_length=1, max_length=100)
    nascimento: date | None = None
    sexo: str | None = Field(None, max_length=20)
    raca: str | None = Field(None, max_length=50)
    estado_civil: str | None = Field(None, max_length=50)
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


# Colunas de `pessoa` além do CPF, na ordem do contrato.
PESSOA_COLUNAS: tuple[str, ...] = tuple(PessoaInput.model_fields)


class PessoaResponse(CamelModel):
    cpf: str
    nome: str
    nascimento: date | None = None
    sexo: str | None = None
    raca: str | None = None
    estado_civil: str | None = None
    telefone_fixo: str | None = None
    celular: str | None = None
    email: str | None = None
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
