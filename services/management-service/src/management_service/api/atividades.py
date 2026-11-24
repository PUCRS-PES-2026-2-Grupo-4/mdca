from fastapi import APIRouter, status, Depends


from management_service.core.audit import require_delete_reason
from management_service.schemas import (
    AtividadeInput,
    AtividadeResponse,
    ParticipacaoPessoaAtividadeCreate,
    ParticipacaoPessoaAtividadeResponse,
    so_digitos,
)
from management_service.services import AtividadeService, ParticipacaoPessoaAtividadeService
from management_service.api.autenticacao import verificar_usuario
router = APIRouter(prefix="/atividades", tags=["Atividades"], dependencies=[Depends(verificar_usuario)])


@router.get("/", response_model=list[AtividadeResponse])
def listar_atividades() -> list[dict]:
    return AtividadeService.listar_atividades()


@router.get("/{atividade_id}", response_model=AtividadeResponse)
def buscar_atividade(atividade_id: int) -> dict:
    return AtividadeService.buscar_atividade_por_id(atividade_id)


@router.post("/", response_model=AtividadeResponse, status_code=status.HTTP_201_CREATED)
def criar_atividade(atividade: AtividadeInput) -> dict:
    atividade_id = AtividadeService.criar_atividade(atividade.model_dump())
    return AtividadeService.buscar_atividade_por_id(atividade_id)


@router.put("/{atividade_id}", response_model=AtividadeResponse)
def atualizar_atividade(atividade_id: int, atividade: AtividadeInput) -> dict:
    AtividadeService.atualizar_atividade(atividade_id, atividade.model_dump())
    return AtividadeService.buscar_atividade_por_id(atividade_id)


@router.delete("/{atividade_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_delete_reason)])
def deletar_atividade(atividade_id: int) -> None:
    AtividadeService.deletar_atividade(atividade_id)


# Participação Pessoa-Atividade (rota auxiliar)
participacao_atividade_router = APIRouter(prefix="/participacoes-atividade", tags=["Participações em Atividades"], dependencies=[Depends(verificar_usuario)])


@participacao_atividade_router.post("/", response_model=ParticipacaoPessoaAtividadeResponse, status_code=status.HTTP_201_CREATED)
def registrar_participante_atividade(participacao: ParticipacaoPessoaAtividadeCreate) -> dict:
    ParticipacaoPessoaAtividadeService.registrar_participante_atividade(
        participacao.pessoa_cpf,
        participacao.atividade_id,
        participacao.presenca,
    )
    return ParticipacaoPessoaAtividadeService.buscar_participacao(participacao.pessoa_cpf, participacao.atividade_id)


@participacao_atividade_router.patch("/{pessoa_cpf}/{atividade_id}", response_model=ParticipacaoPessoaAtividadeResponse)
def marcar_presenca_atividade(pessoa_cpf: str, atividade_id: int, presenca: bool) -> dict:
    cpf = so_digitos(pessoa_cpf)
    ParticipacaoPessoaAtividadeService.marcar_presenca_atividade(cpf, atividade_id, presenca)
    return ParticipacaoPessoaAtividadeService.buscar_participacao(cpf, atividade_id)


@participacao_atividade_router.get("/atividade/{atividade_id}", response_model=list[ParticipacaoPessoaAtividadeResponse])
def listar_participantes_atividade(atividade_id: int) -> list[dict]:
    return ParticipacaoPessoaAtividadeService.listar_participantes_atividade(atividade_id)


@participacao_atividade_router.delete(
    "/{pessoa_cpf}/{atividade_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_delete_reason)],
)
def remover_participante_atividade(pessoa_cpf: str, atividade_id: int) -> None:
    ParticipacaoPessoaAtividadeService.remover_participante_atividade(so_digitos(pessoa_cpf), atividade_id)
