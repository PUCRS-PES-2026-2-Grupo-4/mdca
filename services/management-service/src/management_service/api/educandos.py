
from fastapi import APIRouter, HTTPException, status

from management_service.core.exceptions import ConflictError, DatabaseError, NotFoundError
from management_service.schemas import (
    DoencaCronicaCreate,
    DoencaCronicaResponse,
    DoencaCronicaUpdate,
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
    DoencaCronicaService,
    EducandoService,
    ResponsabilidadeService,
    ResponsavelService,
)

router = APIRouter(prefix="/educandos", tags=["Educandos"])


@router.post("/", response_model=EducandoResponse, status_code=status.HTTP_201_CREATED)
def criar_educando(educando: EducandoCreate):
    try:
        cpf = EducandoService.criar_educando(
            dados_pessoa=educando.pessoa.model_dump(),
            dados_educando=educando.educando.model_dump()
        )
        return EducandoService.buscar_educando_por_cpf(cpf)
    except ConflictError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get("/{cpf}", response_model=EducandoResponse)
def buscar_educando(cpf: str):
    try:
        return EducandoService.buscar_educando_por_cpf(cpf)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get("/", response_model=list[EducandoListResponse])
def listar_educandos():
    try:
        return EducandoService.listar_educandos()
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.patch("/{cpf}", response_model=EducandoResponse)
def atualizar_educando(cpf: str, educando: EducandoUpdate):
    try:
        dados_pessoa = educando.pessoa.model_dump(exclude_unset=True) if educando.pessoa else None
        dados_educando = educando.educando.model_dump(exclude_unset=True) if educando.educando else None
        EducandoService.atualizar_educando(cpf, dados_pessoa, dados_educando)
        return EducandoService.buscar_educando_por_cpf(cpf)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.delete("/{cpf}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_educando(cpf: str):
    try:
        EducandoService.deletar_educando(cpf)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


# Responsáveis
responsavel_router = APIRouter(prefix="/responsaveis", tags=["Responsáveis"])


@responsavel_router.post("/", response_model=ResponsavelResponse, status_code=status.HTTP_201_CREATED)
def criar_responsavel(responsavel: ResponsavelCreate):
    try:
        cpf = ResponsavelService.criar_responsavel(responsavel.model_dump())
        return ResponsavelService.buscar_responsavel_por_cpf(cpf)
    except ConflictError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@responsavel_router.get("/{cpf}", response_model=ResponsavelResponse)
def buscar_responsavel(cpf: str):
    try:
        return ResponsavelService.buscar_responsavel_por_cpf(cpf)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@responsavel_router.get("/", response_model=list[ResponsavelListResponse])
def listar_responsaveis():
    try:
        return ResponsavelService.listar_responsaveis()
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@responsavel_router.patch("/{cpf}", response_model=ResponsavelResponse)
def atualizar_responsavel(cpf: str, responsavel: ResponsavelUpdate):
    try:
        dados = responsavel.model_dump(exclude_unset=True)
        ResponsavelService.atualizar_responsavel(cpf, dados)
        return ResponsavelService.buscar_responsavel_por_cpf(cpf)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@responsavel_router.delete("/{cpf}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_responsavel(cpf: str):
    try:
        ResponsavelService.deletar_responsavel(cpf)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


# Responsabilidades
responsabilidade_router = APIRouter(prefix="/responsabilidades", tags=["Responsabilidades"])


@responsabilidade_router.post("/", response_model=ResponsabilidadeResponse, status_code=status.HTTP_201_CREATED)
def vincular_responsavel(responsabilidade: ResponsabilidadeCreate):
    try:
        ResponsabilidadeService.vincular_responsavel(
            responsabilidade.educando_cpf,
            responsabilidade.responsavel_cpf,
            responsabilidade.vinculo
        )
        return {"message": "Responsável vinculado com sucesso"}
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@responsabilidade_router.get("/educando/{educando_cpf}", response_model=list[ResponsabilidadeResponse])
def listar_responsaveis_do_educando(educando_cpf: str):
    try:
        return ResponsabilidadeService.listar_responsaveis_do_educando(educando_cpf)
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@responsabilidade_router.delete("/{educando_cpf}/{responsavel_cpf}", status_code=status.HTTP_204_NO_CONTENT)
def desvincular_responsavel(educando_cpf: str, responsavel_cpf: str):
    try:
        ResponsabilidadeService.desvincular_responsavel(educando_cpf, responsavel_cpf)
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


# Doenças Crônicas
doenca_router = APIRouter(prefix="/doencas-cronicas", tags=["Doenças Crônicas"])


@doenca_router.post("/", response_model=DoencaCronicaResponse, status_code=status.HTTP_201_CREATED)
def adicionar_doenca_cronica(doenca: DoencaCronicaCreate):
    try:
        doenca_id = DoencaCronicaService.adicionar_doenca_cronica(
            doenca.educando_cpf,
            doenca.nome_doenca,
            doenca.medicamento_continuo or "",
            doenca.observacoes or ""
        )
        doencas = DoencaCronicaService.listar_doencas_cronicas(doenca.educando_cpf)
        return next(d for d in doencas if d["id"] == doenca_id)
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@doenca_router.get("/educando/{educando_cpf}", response_model=list[DoencaCronicaResponse])
def listar_doencas_cronicas(educando_cpf: str):
    try:
        return DoencaCronicaService.listar_doencas_cronicas(educando_cpf)
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@doenca_router.patch("/{doenca_id}", response_model=DoencaCronicaResponse)
def atualizar_doenca_cronica(doenca_id: int, doenca: DoencaCronicaUpdate):
    try:
        DoencaCronicaService.atualizar_doenca_cronica(
            doenca_id,
            doenca.medicamento_continuo or "",
            doenca.observacoes or ""
        )
        return {"message": "Doença crônica atualizada com sucesso"}
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@doenca_router.delete("/{doenca_id}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_doenca_cronica(doenca_id: int):
    try:
        DoencaCronicaService.deletar_doenca_cronica(doenca_id)
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))
