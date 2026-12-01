from datetime import date

from fastapi import APIRouter, Query, status, Depends

from management_service.core.audit import require_delete_reason
from management_service.schemas import (
    FinanciadorCreate,
    FinanciadorInput,
    FinanciadorResponse,
    ParticipacaoPessoaProjetoCreate,
    ParticipacaoPessoaProjetoResponse,
    ProjetoInput,
    ProjetoResponse,
    so_digitos,
)
from management_service.services import (
    FinanciadorService,
    ParticipacaoPessoaProjetoService,
    ProjetoService,
)
from management_service.api.autenticacao import exigir_perfil, verificar_gestao


def _lista(valor: str | None) -> list[str]:
    """Filtro com vários valores separados por vírgula (`tipo=A,B`)."""
    return [item.strip() for item in (valor or "").split(",") if item.strip()]


# Financiadores
router = APIRouter(prefix="/financiadores", tags=["Financiadores"], dependencies=[Depends(verificar_gestao)])


@router.get("/", response_model=list[FinanciadorResponse])
def listar_financiadores() -> list[dict]:
    return FinanciadorService.listar_financiadores()


@router.get("/{cnpj}", response_model=FinanciadorResponse)
def buscar_financiador(cnpj: str) -> dict:
    return FinanciadorService.buscar_financiador_por_cnpj(so_digitos(cnpj))


@router.post("/", response_model=FinanciadorResponse, status_code=status.HTTP_201_CREATED)
def criar_financiador(financiador: FinanciadorCreate) -> dict:
    cnpj = FinanciadorService.criar_financiador(financiador.model_dump())
    return FinanciadorService.buscar_financiador_por_cnpj(cnpj)


@router.put("/{cnpj}", response_model=FinanciadorResponse)
def atualizar_financiador(cnpj: str, financiador: FinanciadorInput) -> dict:
    cnpj = so_digitos(cnpj)
    FinanciadorService.atualizar_financiador(cnpj, financiador.model_dump())
    return FinanciadorService.buscar_financiador_por_cnpj(cnpj)


@router.delete("/{cnpj}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_delete_reason)])
def deletar_financiador(cnpj: str) -> None:
    FinanciadorService.deletar_financiador(so_digitos(cnpj))


# Projetos
# Perfil por rota: só GET / aceita finance (o financial-service repassa o Bearer do usuário, #264).
# Toda rota nova deste router precisa declarar o seu.
projeto_router = APIRouter(prefix="/projetos", tags=["Projetos"])


@projeto_router.get(
    "/", response_model=list[ProjetoResponse],
    dependencies=[Depends(exigir_perfil("management", "admin", "finance"))],
)
def listar_projetos(
    nome: str | None = None,
    tipo: str | None = None,
    financiador_cnpj: str | None = Query(None, alias="financiadorCnpj"),
    periodo: date | None = None,
) -> list[dict]:
    # Também usada pelo financial-service (só `id` e `nome`): continua sendo uma lista simples.
    return ProjetoService.listar_projetos(
        nome=nome.strip() if nome else None,
        tipos=_lista(tipo),
        financiadores=[so_digitos(cnpj) for cnpj in _lista(financiador_cnpj)],
        periodo=periodo,
    )


@projeto_router.get("/{projeto_id}", response_model=ProjetoResponse, dependencies=[Depends(verificar_gestao)])
def buscar_projeto(projeto_id: int) -> dict:
    return ProjetoService.buscar_projeto_por_id(projeto_id)


@projeto_router.post(
    "/", response_model=ProjetoResponse, status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(verificar_gestao)],
)
def criar_projeto(projeto: ProjetoInput) -> dict:
    projeto_id = ProjetoService.criar_projeto(projeto.model_dump())
    return ProjetoService.buscar_projeto_por_id(projeto_id)


@projeto_router.put("/{projeto_id}", response_model=ProjetoResponse, dependencies=[Depends(verificar_gestao)])
def atualizar_projeto(projeto_id: int, projeto: ProjetoInput) -> dict:
    ProjetoService.atualizar_projeto(projeto_id, projeto.model_dump())
    return ProjetoService.buscar_projeto_por_id(projeto_id)


@projeto_router.delete(
    "/{projeto_id}", status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(verificar_gestao), Depends(require_delete_reason)],
)
def deletar_projeto(projeto_id: int) -> None:
    ProjetoService.deletar_projeto(projeto_id)


# Participação Pessoa-Projeto (rota auxiliar)
participacao_projeto_router = APIRouter(prefix="/participacoes-projeto", tags=["Participações em Projetos"], dependencies=[Depends(verificar_gestao)])


@participacao_projeto_router.post("/", response_model=ParticipacaoPessoaProjetoResponse, status_code=status.HTTP_201_CREATED)
def vincular_pessoa_projeto(participacao: ParticipacaoPessoaProjetoCreate) -> dict:
    ParticipacaoPessoaProjetoService.vincular_pessoa_projeto(participacao.pessoa_cpf, participacao.projeto_id)
    return ParticipacaoPessoaProjetoService.buscar_participacao(participacao.pessoa_cpf, participacao.projeto_id)


@participacao_projeto_router.get("/projeto/{projeto_id}", response_model=list[ParticipacaoPessoaProjetoResponse])
def listar_pessoas_do_projeto(projeto_id: int) -> list[dict]:
    return ParticipacaoPessoaProjetoService.listar_pessoas_do_projeto(projeto_id)


@participacao_projeto_router.delete(
    "/{pessoa_cpf}/{projeto_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_delete_reason)],
)
def desvincular_pessoa_projeto(pessoa_cpf: str, projeto_id: int) -> None:
    ParticipacaoPessoaProjetoService.desvincular_pessoa_projeto(so_digitos(pessoa_cpf), projeto_id)
