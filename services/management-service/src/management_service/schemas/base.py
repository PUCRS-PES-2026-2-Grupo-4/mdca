"""Base comum dos schemas: JSON em camelCase e CPF/CNPJ só com dígitos."""

import re
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Atributos em snake_case no Python, camelCase no JSON (entrada e saída)."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


def so_digitos(valor: str) -> str:
    return re.sub(r"\D", "", valor)


def _documento(nome: str, tamanho: int):  # noqa: ANN202
    def validar(valor: str) -> str:
        digitos = so_digitos(valor)
        if len(digitos) != tamanho:
            raise ValueError(f"{nome} deve ter {tamanho} dígitos")
        return digitos

    return validar


# Aceitam com ou sem máscara e guardam só os dígitos.
Cpf = Annotated[str, AfterValidator(_documento("CPF", 11))]
Cnpj = Annotated[str, AfterValidator(_documento("CNPJ", 14))]


class ProjetoRef(CamelModel):
    id: int
    nome: str
