
from fastapi import APIRouter, HTTPException, status

from management_service.core.exceptions import ConflictError, DatabaseError, NotFoundError
from management_service.schemas import (
    FinanciadorCreate,
    FinanciadorListResponse,
    FinanciadorResponse,
    FinanciadorUpdate,
    ParticipacaoPessoaProjetoCreate,
    ParticipacaoPessoaProjetoResponse,
    ProjetoCreate,
    ProjetoListResponse,
    ProjetoResponse,
    ProjetoUpdate,
)
from management_service.services import (
    FinanciadorService,
    ParticipacaoPessoaProjetoService,
    ProjetoService,
)

router = APIRouter(prefix="/financiadores", tags=["Financiadores"])


@router.post("/", response_model=FinanciadorResponse, status_code=status.HTTP_201_CREATED)
def criar_financiador(financiador: FinanciadorCreate):
    try:
        cnpj = FinanciadorService.criar_financiador(financiador.model_dump())
        return FinanciadorService.buscar_financiador_por_cnpj(cnpj)
    except ConflictError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get("/{cnpj}", response_model=FinanciadorResponse)
def buscar_financiador(cnpj: str):
    try:
        return FinanciadorService.buscar_financiador_por_cnpj(cnpj)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get("/", response_model=list[FinanciadorListResponse])
def listar_financiadores():
    try:
        return FinanciadorService.listar_financiadores()
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.patch("/{cnpj}", response_model=FinanciadorResponse)
def atualizar_financiador(cnpj: str, financiador: FinanciadorUpdate):
    try:
        dados = financiador.model_dump(exclude_unset=True)
        FinanciadorService.atualizar_financiador(cnpj, dados)
        return FinanciadorService.buscar_financiador_por_cnpj(cnpj)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.delete("/{cnpj}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_financiador(cnpj: str):
    try:
        FinanciadorService.deletar_financiador(cnpj)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


# Projetos
projeto_router = APIRouter(prefix="/projetos", tags=["Projetos"])


@projeto_router.post("/", response_model=ProjetoResponse, status_code=status.HTTP_201_CREATED)
def criar_projeto(projeto: ProjetoCreate):
    try:
        ProjetoService.criar_projeto(
            projeto_id=projeto.id,
            nome=projeto.nome,
            data_inicio=str(projeto.data_inicio),
            data_fim=str(projeto.data_fim) if projeto.data_fim else None,
            tipo=projeto.tipo,
            financiador_cnpj=projeto.financiador_cnpj
        )
        return ProjetoService.buscar_projeto_por_id(projeto.id)
    except ConflictError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@projeto_router.get("/{projeto_id}", response_model=ProjetoResponse)
def buscar_projeto(projeto_id: int):
    try:
        return ProjetoService.buscar_projeto_por_id(projeto_id)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@projeto_router.get("/", response_model=list[ProjetoListResponse])
def listar_projetos():
    try:
        return ProjetoService.listar_projetos()
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@projeto_router.patch("/{projeto_id}", response_model=ProjetoResponse)
def atualizar_projeto(projeto_id: int, projeto: ProjetoUpdate):
    try:
        dados = projeto.model_dump(exclude_unset=True)
        if "data_inicio" in dados and dados["data_inicio"]:
            dados["data_inicio"] = str(dados["data_inicio"])
        if "data_fim" in dados and dados["data_fim"]:
            dados["data_fim"] = str(dados["data_fim"])
        ProjetoService.atualizar_projeto(projeto_id, dados)
        return ProjetoService.buscar_projeto_por_id(projeto_id)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@projeto_router.delete("/{projeto_id}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_projeto(projeto_id: int):
    try:
        ProjetoService.deletar_projeto(projeto_id)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


# Participação Pessoa-Projeto
participacao_projeto_router = APIRouter(prefix="/participacoes-projeto", tags=["Participações em Projetos"])


@participacao_projeto_router.post("/", response_model=ParticipacaoPessoaProjetoResponse, status_code=status.HTTP_201_CREATED)
def vincular_pessoa_projeto(participacao: ParticipacaoPessoaProjetoCreate):
    try:
        ParticipacaoPessoaProjetoService.vincular_pessoa_projeto(participacao.pessoa_cpf, participacao.projeto_id)
        return {"message": "Pessoa vinculada ao projeto com sucesso"}
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@participacao_projeto_router.get("/projeto/{projeto_id}", response_model=list[ParticipacaoPessoaProjetoResponse])
def listar_pessoas_do_projeto(projeto_id: int):
    try:
        return ParticipacaoPessoaProjetoService.listar_pessoas_do_projeto(projeto_id)
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@participacao_projeto_router.delete("/{pessoa_cpf}/{projeto_id}", status_code=status.HTTP_204_NO_CONTENT)
def desvincular_pessoa_projeto(pessoa_cpf: str, projeto_id: int):
    try:
        ParticipacaoPessoaProjetoService.desvincular_pessoa_projeto(pessoa_cpf, projeto_id)
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))
