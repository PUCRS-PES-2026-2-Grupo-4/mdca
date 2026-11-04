from fastapi import APIRouter, status

from management_service.schemas import (
    AtividadeCreate,
    #AtividadeListResponse,
    AtividadeResponse,
    AtividadeUpdate,
    ParticipacaoPessoaAtividadeCreate,
    ParticipacaoPessoaAtividadeResponse,
)
from management_service.services import AtividadeService, ParticipacaoPessoaAtividadeService

router = APIRouter(prefix="/atividades", tags=["Atividades"])


@router.post("/", response_model=AtividadeResponse, status_code=status.HTTP_201_CREATED)
def criar_atividade(atividade: AtividadeCreate) -> dict:
    atividade_id = AtividadeService.criar_atividade(
        titulo=atividade.titulo,
        data_hora=atividade.data_hora.isoformat(),
        projeto_id=atividade.projeto_id
    )
    return AtividadeService.buscar_atividade_por_id(atividade_id)


@router.get("/{atividade_id}", response_model=AtividadeResponse)
def buscar_atividade(atividade_id: int) -> dict:
    return AtividadeService.buscar_atividade_por_id(atividade_id)


# @router.get("/projeto/{projeto_id}", response_model=list[AtividadeListResponse])
# def listar_atividades_por_projeto(projeto_id: int) -> list[dict]:
#     return AtividadeService.listar_atividades_por_projeto(projeto_id)


@router.patch("/{atividade_id}", response_model=AtividadeResponse)
def atualizar_atividade(atividade_id: int, atividade: AtividadeUpdate) -> dict:
    dados = atividade.model_dump(exclude_unset=True)
    if "data_hora" in dados and dados["data_hora"]:
        dados["data_hora"] = dados["data_hora"].isoformat()
    AtividadeService.atualizar_atividade(
        atividade_id,
        titulo=dados.get("titulo"),
        data_hora=dados.get("data_hora"),
        projeto_id=dados.get("projeto_id")
    )
    return AtividadeService.buscar_atividade_por_id(atividade_id)


@router.delete("/{atividade_id}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_atividade(atividade_id: int) -> None:
    AtividadeService.deletar_atividade(atividade_id)


# Participação Pessoa-Atividade
participacao_atividade_router = APIRouter(prefix="/participacoes-atividade", tags=["Participações em Atividades"])


@participacao_atividade_router.post("/", response_model=ParticipacaoPessoaAtividadeResponse, status_code=status.HTTP_201_CREATED)
def registrar_participante_atividade(participacao: ParticipacaoPessoaAtividadeCreate) -> dict:
    ParticipacaoPessoaAtividadeService.registrar_participante_atividade(
        participacao.pessoa_cpf,
        participacao.atividade_id,
        participacao.presenca
    )
    return ParticipacaoPessoaAtividadeService.buscar_participacao(participacao.pessoa_cpf, participacao.atividade_id)


@participacao_atividade_router.patch("/{pessoa_cpf}/{atividade_id}", response_model=ParticipacaoPessoaAtividadeResponse)
def marcar_presenca_atividade(pessoa_cpf: str, atividade_id: int, presenca: bool) -> dict:
    ParticipacaoPessoaAtividadeService.marcar_presenca_atividade(pessoa_cpf, atividade_id, presenca)
    return ParticipacaoPessoaAtividadeService.buscar_participacao(pessoa_cpf, atividade_id)


@participacao_atividade_router.get("/atividade/{atividade_id}", response_model=list[ParticipacaoPessoaAtividadeResponse])
def listar_participantes_atividade(atividade_id: int) -> list[dict]:
    return ParticipacaoPessoaAtividadeService.listar_participantes_atividade(atividade_id)


@participacao_atividade_router.delete("/{pessoa_cpf}/{atividade_id}", status_code=status.HTTP_204_NO_CONTENT)
def remover_participante_atividade(pessoa_cpf: str, atividade_id: int) -> None:
    ParticipacaoPessoaAtividadeService.remover_participante_atividade(pessoa_cpf, atividade_id)
