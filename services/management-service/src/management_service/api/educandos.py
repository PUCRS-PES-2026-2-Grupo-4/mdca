from fastapi import APIRouter, status, Depends

from management_service.core.audit import require_delete_reason
from management_service.schemas import (
    EducandoCreate,
    EducandoInput,
    EducandoResponse,
    ResponsabilidadeCreate,
    ResponsabilidadeResponse,
    ResponsavelCreate,
    ResponsavelResponse,
    ResponsavelUpdate,
    so_digitos,
)
from management_service.services import (
    EducandoService,
    ResponsabilidadeService,
    ResponsavelService,
)
from management_service.api.autenticacao import verificar_usuario

router = APIRouter(prefix="/educandos", tags=["Educandos"], dependencies=[Depends(verificar_usuario)])


@router.get("/", response_model=list[EducandoResponse])
def listar_educandos() -> list[dict]:
    return EducandoService.listar_educandos()


@router.get("/{cpf}", response_model=EducandoResponse)
def buscar_educando(cpf: str) -> dict:
    return EducandoService.buscar_educando_por_cpf(so_digitos(cpf))


@router.post("/", response_model=EducandoResponse, status_code=status.HTTP_201_CREATED)
def criar_educando(educando: EducandoCreate) -> dict:
    cpf = EducandoService.criar_educando(educando.cpf, educando.model_dump())
    return EducandoService.buscar_educando_por_cpf(cpf)


@router.put("/{cpf}", response_model=EducandoResponse)
def atualizar_educando(cpf: str, educando: EducandoInput) -> dict:
    cpf = so_digitos(cpf)
    EducandoService.atualizar_educando(cpf, educando.model_dump())
    return EducandoService.buscar_educando_por_cpf(cpf)


@router.delete("/{cpf}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_delete_reason)])
def deletar_educando(cpf: str) -> None:
    EducandoService.deletar_educando(so_digitos(cpf))


# Responsáveis (rota auxiliar; a tela grava responsáveis dentro do educando)
responsavel_router = APIRouter(prefix="/responsaveis", tags=["Responsáveis"], dependencies=[Depends(verificar_usuario)])


@responsavel_router.get("/", response_model=list[ResponsavelResponse])
def listar_responsaveis() -> list[dict]:
    return ResponsavelService.listar_responsaveis()


@responsavel_router.get("/{cpf}", response_model=ResponsavelResponse)
def buscar_responsavel(cpf: str) -> dict:
    return ResponsavelService.buscar_responsavel_por_cpf(so_digitos(cpf))


@responsavel_router.post("/", response_model=ResponsavelResponse, status_code=status.HTTP_201_CREATED)
def criar_responsavel(responsavel: ResponsavelCreate) -> dict:
    cpf = ResponsavelService.criar_responsavel(responsavel.model_dump())
    return ResponsavelService.buscar_responsavel_por_cpf(cpf)


@responsavel_router.patch("/{cpf}", response_model=ResponsavelResponse)
def atualizar_responsavel(cpf: str, responsavel: ResponsavelUpdate) -> dict:
    cpf = so_digitos(cpf)
    ResponsavelService.atualizar_responsavel(cpf, responsavel.model_dump(exclude_unset=True))
    return ResponsavelService.buscar_responsavel_por_cpf(cpf)


@responsavel_router.delete("/{cpf}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_delete_reason)])
def deletar_responsavel(cpf: str) -> None:
    ResponsavelService.deletar_responsavel(so_digitos(cpf))


# Responsabilidades (rota auxiliar)
responsabilidade_router = APIRouter(prefix="/responsabilidades", tags=["Responsabilidades"], dependencies=[Depends(verificar_usuario)])


@responsabilidade_router.post("/", response_model=ResponsabilidadeResponse, status_code=status.HTTP_201_CREATED)
def vincular_responsavel(responsabilidade: ResponsabilidadeCreate) -> dict:
    ResponsabilidadeService.vincular_responsavel(
        responsabilidade.educando_cpf,
        responsabilidade.responsavel_cpf,
        responsabilidade.vinculo,
    )
    return ResponsabilidadeService.buscar_responsabilidade(
        responsabilidade.educando_cpf, responsabilidade.responsavel_cpf
    )


@responsabilidade_router.get("/educando/{educando_cpf}", response_model=list[ResponsabilidadeResponse])
def listar_responsaveis_do_educando(educando_cpf: str) -> list[dict]:
    return ResponsabilidadeService.listar_responsaveis_do_educando(so_digitos(educando_cpf))


@responsabilidade_router.delete(
    "/{educando_cpf}/{responsavel_cpf}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_delete_reason)],
)
def desvincular_responsavel(educando_cpf: str, responsavel_cpf: str) -> None:
    ResponsabilidadeService.desvincular_responsavel(so_digitos(educando_cpf), so_digitos(responsavel_cpf))
