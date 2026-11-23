"""Funcionários (tela Equipe)."""

from typing import Literal

from pydantic import Field

from management_service.schemas.base import Cnpj, Cpf, ProjetoRef
from management_service.schemas.pessoa import PessoaInput, PessoaResponse

TipoFuncionario = Literal["clt", "pj", "voluntario"]


class FuncionarioInput(PessoaInput):
    """Corpo do PUT (o CPF vem no caminho)."""

    tipo: TipoFuncionario | None = None
    cnpj: Cnpj | None = None
    ctps: str | None = Field(None, max_length=30)
    projeto_ids: list[int] = Field(default_factory=list)


class FuncionarioCreate(FuncionarioInput):
    """Corpo do POST."""

    cpf: Cpf


class FuncionarioResponse(PessoaResponse):
    tipo: str | None = None
    cnpj: str | None = None
    ctps: str | None = None
    projetos: list[ProjetoRef] = Field(default_factory=list)
