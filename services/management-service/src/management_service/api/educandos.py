from fastapi import APIRouter, status

from management_service.schemas import (
    EducandoCreate,
    EducandoListResponse,
    EducandoResponse,
    EducandoUpdate,
    ResponsabilidadeCreate,
    ResponsabilidadeResponse,
    ResponsavelCreate,
    ResponsavelListResponse,
    ResponsavelResponse,
    ResponsavelUpdate,
)
from management_service.services import (
    EducandoService,
    ResponsabilidadeService,
    ResponsavelService,
)

router = APIRouter(prefix="/educandos", tags=["Educandos"])


@router.post("/", response_model=EducandoResponse, status_code=status.HTTP_201_CREATED)
def criar_educando(educando: EducandoCreate) -> dict:
    cpf = EducandoService.criar_educando(
        dados_pessoa=educando.pessoa.model_dump(),
        dados_educando=educando.educando.model_dump()
    )
    return EducandoService.buscar_educando_por_cpf(cpf)


@router.get("/{cpf}", response_model=EducandoResponse)
def buscar_educando(cpf: str) -> dict:
    return EducandoService.buscar_educando_por_cpf(cpf)


@router.get("/", response_model=list[EducandoListResponse])
def listar_educandos() -> list[dict]:
    return EducandoService.listar_educandos()


@router.patch("/{cpf}", response_model=EducandoResponse)
def atualizar_educando(cpf: str, educando: EducandoUpdate) -> dict:
    dados_pessoa = educando.pessoa.model_dump(exclude_unset=True) if educando.pessoa else None
    dados_educando = educando.educando.model_dump(exclude_unset=True) if educando.educando else None
    EducandoService.atualizar_educando(cpf, dados_pessoa, dados_educando)
    return EducandoService.buscar_educando_por_cpf(cpf)


@router.delete("/{cpf}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_educando(cpf: str) -> None:
    EducandoService.deletar_educando(cpf)


# Responsáveis
responsavel_router = APIRouter(prefix="/responsaveis", tags=["Responsáveis"])


@responsavel_router.post("/", response_model=ResponsavelResponse, status_code=status.HTTP_201_CREATED)
def criar_responsavel(responsavel: ResponsavelCreate) -> dict:
    cpf = ResponsavelService.criar_responsavel(responsavel.model_dump())
    return ResponsavelService.buscar_responsavel_por_cpf(cpf)


@responsavel_router.get("/{cpf}", response_model=ResponsavelResponse)
def buscar_responsavel(cpf: str) -> dict:
    return ResponsavelService.buscar_responsavel_por_cpf(cpf)


@responsavel_router.get("/", response_model=list[ResponsavelListResponse])
def listar_responsaveis() -> list[dict]:
    return ResponsavelService.listar_responsaveis()


@responsavel_router.patch("/{cpf}", response_model=ResponsavelResponse)
def atualizar_responsavel(cpf: str, responsavel: ResponsavelUpdate) -> dict:
    dados = responsavel.model_dump(exclude_unset=True)
    ResponsavelService.atualizar_responsavel(cpf, dados)
    return ResponsavelService.buscar_responsavel_por_cpf(cpf)


@responsavel_router.delete("/{cpf}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_responsavel(cpf: str) -> None:
    ResponsavelService.deletar_responsavel(cpf)


# Responsabilidades
responsabilidade_router = APIRouter(prefix="/responsabilidades", tags=["Responsabilidades"])


@responsabilidade_router.post("/", response_model=ResponsabilidadeResponse, status_code=status.HTTP_201_CREATED)
def vincular_responsavel(responsabilidade: ResponsabilidadeCreate) -> dict:
    ResponsabilidadeService.vincular_responsavel(
        responsabilidade.educando_cpf,
        responsabilidade.responsavel_cpf,
        responsabilidade.vinculo
    )
    return ResponsabilidadeService.buscar_responsabilidade(
        responsabilidade.educando_cpf, responsabilidade.responsavel_cpf
    )


@responsabilidade_router.get("/educando/{educando_cpf}", response_model=list[ResponsabilidadeResponse])
def listar_responsaveis_do_educando(educando_cpf: str) -> list[dict]:
    return ResponsabilidadeService.listar_responsaveis_do_educando(educando_cpf)


@responsabilidade_router.delete("/{educando_cpf}/{responsavel_cpf}", status_code=status.HTTP_204_NO_CONTENT)
def desvincular_responsavel(educando_cpf: str, responsavel_cpf: str) -> None:
    ResponsabilidadeService.desvincular_responsavel(educando_cpf, responsavel_cpf)
