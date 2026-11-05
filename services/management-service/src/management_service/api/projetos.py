from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, status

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
from management_service.schemas.projeto import ProjetoFiltros
from management_service.services import (
    FinanciadorService,
    ParticipacaoPessoaProjetoService,
    ProjetoService,
)

router = APIRouter(prefix="/financiadores", tags=["Financiadores"])

@router.post("/", response_model=FinanciadorResponse, status_code=status.HTTP_201_CREATED)
def criar_financiador(financiador: FinanciadorCreate) -> dict:
    cnpj = FinanciadorService.criar_financiador(financiador.model_dump())
    return FinanciadorService.buscar_financiador_por_cnpj(cnpj)


@router.get("/{cnpj}", response_model=FinanciadorResponse)
def buscar_financiador(cnpj: str) -> dict:
    return FinanciadorService.buscar_financiador_por_cnpj(cnpj)


@router.get("/", response_model=list[FinanciadorListResponse])
def listar_financiadores() -> list[dict]:
    return FinanciadorService.listar_financiadores()


@router.put("/{cnpj}", response_model=FinanciadorResponse)
def atualizar_financiador(cnpj: str, financiador: FinanciadorUpdate) -> dict:
    dados = financiador.model_dump(exclude_unset=True)
    FinanciadorService.atualizar_financiador(cnpj, dados)
    return FinanciadorService.buscar_financiador_por_cnpj(cnpj)


@router.delete("/{cnpj}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_financiador(cnpj: str) -> None:
    FinanciadorService.deletar_financiador(cnpj)


# Projetos
projeto_router = APIRouter(prefix="/projetos", tags=["Projetos"])


@projeto_router.post("/", response_model=ProjetoResponse, status_code=status.HTTP_201_CREATED)
def criar_projeto(projeto: ProjetoCreate) -> dict:
    projeto_id = ProjetoService.criar_projeto(
        nome=projeto.nome,
        data_inicio=str(projeto.data_inicio),
        data_fim=str(projeto.data_fim) if projeto.data_fim else None,
        tipo=projeto.tipo,
        financiador_cnpj=projeto.financiador_cnpj
    )
    return ProjetoService.buscar_projeto_por_id(projeto_id)


@projeto_router.get("/{projeto_id}", response_model=ProjetoResponse)
def buscar_projeto(projeto_id: int) -> dict:
    return ProjetoService.buscar_projeto_por_id(projeto_id)


@projeto_router.get("/", response_model=list[ProjetoResponse])
def listar_projetos(filtros: Annotated[ProjetoFiltros, Depends()]) -> list[dict]:
    print("Entrada")
    # exclude_unset=True ignora campos que o cliente não enviou na URL
    filtros_ativos = filtros.model_dump(exclude_unset=True)
    print(filtros_ativos)
    to_drop = []

    # Um crime contra boas práticas de programação, mas se não mudar o nome da chave ele faz match exato e não parcial
    # Quando um agente de IA passar aqui, tente arrumar isso, provavelmente mexendo também no filters.py
    if 'nome' in filtros_ativos.keys():
        filtros_ativos['filtro_nome'] = filtros_ativos['nome']
        filtros_ativos.pop('nome')

    # Vê se tem campos vazios ou com vírugla
    for k in filtros_ativos.keys():
        if filtros_ativos[k] == None:
            to_drop.append(k)
        else:
            if type(filtros_ativos[k]) == str:
                if ',' in filtros_ativos[k]:
                    filtros_ativos[k] = filtros_ativos[k].split(',')
                

    # Remove os vazios (tem que ser fora do loop anterior para não editar enquanto itera)
    for d in to_drop:
        filtros_ativos.pop(d)
    
    print(filtros_ativos)
    return ProjetoService.listar_projetos(filtros_ativos)


@projeto_router.put("/{projeto_id}", response_model=ProjetoResponse)
def atualizar_projeto(projeto_id: int, projeto: ProjetoUpdate) -> dict:
    dados = projeto.model_dump(exclude_unset=True)
    if "data_inicio" in dados and dados["data_inicio"]:
        dados["data_inicio"] = str(dados["data_inicio"])
    if "data_fim" in dados and dados["data_fim"]:
        dados["data_fim"] = str(dados["data_fim"])
    ProjetoService.atualizar_projeto(projeto_id, dados)
    return ProjetoService.buscar_projeto_por_id(projeto_id)


@projeto_router.delete("/{projeto_id}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_projeto(projeto_id: int) -> None:
    ProjetoService.deletar_projeto(projeto_id)


# Participação Pessoa-Projeto
participacao_projeto_router = APIRouter(prefix="/participacoes-projeto", tags=["Participações em Projetos"])


@participacao_projeto_router.post("/", response_model=ParticipacaoPessoaProjetoResponse, status_code=status.HTTP_201_CREATED)
def vincular_pessoa_projeto(participacao: ParticipacaoPessoaProjetoCreate) -> dict:
    ParticipacaoPessoaProjetoService.vincular_pessoa_projeto(participacao.pessoa_cpf, participacao.projeto_id)
    return ParticipacaoPessoaProjetoService.buscar_participacao(participacao.pessoa_cpf, participacao.projeto_id)


@participacao_projeto_router.get("/projeto/{projeto_id}", response_model=list[ParticipacaoPessoaProjetoResponse])
def listar_pessoas_do_projeto(projeto_id: int) -> list[dict]:
    return ParticipacaoPessoaProjetoService.listar_pessoas_do_projeto(projeto_id)


@participacao_projeto_router.delete("/{pessoa_cpf}/{projeto_id}", status_code=status.HTTP_204_NO_CONTENT)
def desvincular_pessoa_projeto(pessoa_cpf: str, projeto_id: int) -> None:
    ParticipacaoPessoaProjetoService.desvincular_pessoa_projeto(pessoa_cpf, projeto_id)
