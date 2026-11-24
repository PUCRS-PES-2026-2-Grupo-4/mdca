from typing import Literal

from fastapi import APIRouter, Depends, Query, Request

from management_service.api.autenticacao import verificar_usuario
from management_service.core.exceptions import ValidationError
from management_service.schemas.auditoria import AuditSearchResponse
from management_service.services.auditoria import AuditoriaService

router = APIRouter(
    prefix="/audit-log",
    tags=["Auditoria"],
    dependencies=[Depends(verificar_usuario)],
)


@router.get(
    "/search",
    response_model=AuditSearchResponse,
    summary="Consultar a auditoria da gestão",
    description=(
        "Exige Authorization: Bearer <token>, usuário ativo e perfil management ou admin. "
        "Retorna somente o domínio gestao, com os eventos mais recentes primeiro. "
        "totals respeita período, entidade e busca textual, mas ignora o filtro action."
    ),
    responses={
        400: {"description": "Filtro inválido"},
        401: {"description": "Token de acesso ausente ou inválido"},
        403: {"description": "Usuário inativo ou sem permissão"},
        500: {"description": "Erro interno do servidor"},
        503: {"description": "Serviço de autenticação indisponível"},
    },
)
def buscar_auditoria(
    request: Request,
    action: str = Query("", description="Ações separadas por vírgula"),
    from_date: str = Query("", alias="from", description="Data inicial inclusiva (YYYY-MM-DD, São Paulo)"),
    to_date: str = Query("", alias="to", description="Data final inclusiva (YYYY-MM-DD, São Paulo)"),
    search: str = Query("", description="Busca na descrição, identificação da entidade e usuário, sem distinguir acentos e maiúsculas"),
    entity_type: str = Query("", alias="entityType", description="Tipo exato da entidade de gestão"),
    entity_id: str = Query("", alias="entityId", description="Identificador textual exato, preservando CPF/CNPJ e chaves compostas"),
    domain: Literal["gestao"] = Query("gestao", description="Domínio fixo desta consulta"),
) -> AuditSearchResponse:
    # Validate every occurrence so repeated parameters cannot hide another domain.
    if any(value != domain for value in request.query_params.getlist("domain")):
        raise ValidationError("domain inválido. Use gestao.", field="domain")
    return AuditoriaService.buscar(
        action=action, from_date=from_date, to_date=to_date, search=search,
        entity_type=entity_type, entity_id=entity_id,
    )
