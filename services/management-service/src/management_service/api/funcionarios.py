from fastapi import APIRouter, status, Depends

from management_service.core.audit import require_delete_reason
from management_service.schemas import (
    FuncionarioCreate,
    FuncionarioInput,
    FuncionarioResponse,
    so_digitos,
)
from management_service.services import FuncionarioService
from management_service.api.autenticacao import verificar_usuario

router = APIRouter(prefix="/funcionarios", tags=["Funcionários"], dependencies=[Depends(verificar_usuario)])


@router.get("/", response_model=list[FuncionarioResponse])
def listar_funcionarios() -> list[dict]:
    return FuncionarioService.listar_funcionarios()


@router.get("/{cpf}", response_model=FuncionarioResponse)
def buscar_funcionario(cpf: str) -> dict:
    return FuncionarioService.buscar_funcionario_por_cpf(so_digitos(cpf))


@router.post("/", response_model=FuncionarioResponse, status_code=status.HTTP_201_CREATED)
def criar_funcionario(funcionario: FuncionarioCreate) -> dict:
    cpf = FuncionarioService.criar_funcionario(funcionario.cpf, funcionario.model_dump())
    return FuncionarioService.buscar_funcionario_por_cpf(cpf)


@router.put("/{cpf}", response_model=FuncionarioResponse)
def atualizar_funcionario(cpf: str, funcionario: FuncionarioInput) -> dict:
    cpf = so_digitos(cpf)
    FuncionarioService.atualizar_funcionario(cpf, funcionario.model_dump())
    return FuncionarioService.buscar_funcionario_por_cpf(cpf)


@router.delete("/{cpf}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_delete_reason)])
def deletar_funcionario(cpf: str) -> None:
    FuncionarioService.deletar_funcionario(so_digitos(cpf))
