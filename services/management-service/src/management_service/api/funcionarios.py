
from fastapi import APIRouter, HTTPException, status

from management_service.core.exceptions import ConflictError, DatabaseError, NotFoundError
from management_service.schemas import (
    FuncionarioCreate,
    FuncionarioListResponse,
    FuncionarioResponse,
    FuncionarioUpdate,
)
from management_service.services import (
    FuncionarioService,
)

router = APIRouter(prefix="/funcionarios", tags=["Funcionários"])


@router.post("/", response_model=FuncionarioResponse, status_code=status.HTTP_201_CREATED)
def criar_funcionario(funcionario: FuncionarioCreate) -> dict:
    try:
        cpf = FuncionarioService.criar_funcionario(
            dados_pessoa=funcionario.pessoa.model_dump(),
            dados_funcionario=funcionario.funcionario.model_dump()
        )
        return FuncionarioService.buscar_funcionario_por_cpf(cpf)
    except ConflictError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e)) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@router.get("/{cpf}", response_model=FuncionarioResponse)
def buscar_funcionario(cpf: str) -> dict:
    try:
        return FuncionarioService.buscar_funcionario_por_cpf(cpf)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e)) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@router.get("/", response_model=list[FuncionarioListResponse])
def listar_funcionarios() -> list[dict]:
    try:
        return FuncionarioService.listar_funcionarios()
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@router.patch("/{cpf}", response_model=FuncionarioResponse)
def atualizar_funcionario(cpf: str, funcionario: FuncionarioUpdate) -> dict:
    try:
        dados_pessoa = funcionario.pessoa.model_dump(exclude_unset=True) if funcionario.pessoa else None
        dados_funcionario = funcionario.funcionario.model_dump(exclude_unset=True) if funcionario.funcionario else None
        FuncionarioService.atualizar_funcionario(cpf, dados_pessoa, dados_funcionario)
        return FuncionarioService.buscar_funcionario_por_cpf(cpf)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e)) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@router.delete("/{cpf}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_funcionario(cpf: str) -> None:
    try:
        FuncionarioService.deletar_funcionario(cpf)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e)) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e
