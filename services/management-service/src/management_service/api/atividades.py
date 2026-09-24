
from fastapi import APIRouter, HTTPException, status

from management_service.core.exceptions import ConflictError, DatabaseError, NotFoundError
from management_service.schemas import (
    AtividadeCreate,
    AtividadeListResponse,
    AtividadeResponse,
    AtividadeUpdate,
    ParticipacaoPessoaAtividadeCreate,
    ParticipacaoPessoaAtividadeResponse,
)
from management_service.services import AtividadeService, ParticipacaoPessoaAtividadeService

router = APIRouter(prefix="/atividades", tags=["Atividades"])


@router.post("/", response_model=AtividadeResponse, status_code=status.HTTP_201_CREATED)
def criar_atividade(atividade: AtividadeCreate) -> dict:
    try:
        AtividadeService.criar_atividade(
            atividade_id=atividade.id,
            titulo=atividade.titulo,
            data_hora=atividade.data_hora.isoformat(),
            projeto_id=atividade.projeto_id
        )
        return AtividadeService.buscar_atividade_por_id(atividade.id)
    except ConflictError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e)) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@router.get("/{atividade_id}", response_model=AtividadeResponse)
def buscar_atividade(atividade_id: int) -> dict:
    try:
        return AtividadeService.buscar_atividade_por_id(atividade_id)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e)) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@router.get("/projeto/{projeto_id}", response_model=list[AtividadeListResponse])
def listar_atividades_por_projeto(projeto_id: int) -> list[dict]:
    try:
        return AtividadeService.listar_atividades_por_projeto(projeto_id)
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@router.patch("/{atividade_id}", response_model=AtividadeResponse)
def atualizar_atividade(atividade_id: int, atividade: AtividadeUpdate) -> dict:
    try:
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
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e)) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@router.delete("/{atividade_id}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_atividade(atividade_id: int) -> None:
    try:
        AtividadeService.deletar_atividade(atividade_id)
    except NotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e)) from e
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


# Participação Pessoa-Atividade
participacao_atividade_router = APIRouter(prefix="/participacoes-atividade", tags=["Participações em Atividades"])


@participacao_atividade_router.post("/", response_model=ParticipacaoPessoaAtividadeResponse, status_code=status.HTTP_201_CREATED)
def registrar_participante_atividade(participacao: ParticipacaoPessoaAtividadeCreate) -> dict:
    try:
        ParticipacaoPessoaAtividadeService.registrar_participante_atividade(
            participacao.pessoa_cpf,
            participacao.atividade_id,
            participacao.presenca
        )
        return {"message": "Participante registrado na atividade com sucesso"}
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@participacao_atividade_router.patch("/{pessoa_cpf}/{atividade_id}", response_model=ParticipacaoPessoaAtividadeResponse)
def marcar_presenca_atividade(pessoa_cpf: str, atividade_id: int, presenca: bool) -> dict:
    try:
        ParticipacaoPessoaAtividadeService.marcar_presenca_atividade(pessoa_cpf, atividade_id, presenca)
        return {"message": "Presença atualizada com sucesso"}
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@participacao_atividade_router.get("/atividade/{atividade_id}", response_model=list[ParticipacaoPessoaAtividadeResponse])
def listar_participantes_atividade(atividade_id: int) -> list[dict]:
    try:
        return ParticipacaoPessoaAtividadeService.listar_participantes_atividade(atividade_id)
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e


@participacao_atividade_router.delete("/{pessoa_cpf}/{atividade_id}", status_code=status.HTTP_204_NO_CONTENT)
def remover_participante_atividade(pessoa_cpf: str, atividade_id: int) -> None:
    try:
        ParticipacaoPessoaAtividadeService.remover_participante_atividade(pessoa_cpf, atividade_id)
    except DatabaseError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e)) from e
