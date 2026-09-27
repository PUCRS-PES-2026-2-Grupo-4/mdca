from fastapi import APIRouter, status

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
    cpf = FuncionarioService.criar_funcionario(
        dados_pessoa=funcionario.pessoa.model_dump(),
        dados_funcionario=funcionario.funcionario.model_dump()
    )
    return FuncionarioService.buscar_funcionario_por_cpf(cpf)


@router.get("/{cpf}", response_model=FuncionarioResponse)
def buscar_funcionario(cpf: str) -> dict:
    return FuncionarioService.buscar_funcionario_por_cpf(cpf)


@router.get("/", response_model=list[FuncionarioListResponse])
def listar_funcionarios() -> list[dict]:
    return FuncionarioService.listar_funcionarios()


@router.patch("/{cpf}", response_model=FuncionarioResponse)
def atualizar_funcionario(cpf: str, funcionario: FuncionarioUpdate) -> dict:
    dados_pessoa = funcionario.pessoa.model_dump(exclude_unset=True) if funcionario.pessoa else None
    dados_funcionario = funcionario.funcionario.model_dump(exclude_unset=True) if funcionario.funcionario else None
    FuncionarioService.atualizar_funcionario(cpf, dados_pessoa, dados_funcionario)
    return FuncionarioService.buscar_funcionario_por_cpf(cpf)


@router.delete("/{cpf}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_funcionario(cpf: str) -> None:
    FuncionarioService.deletar_funcionario(cpf)
