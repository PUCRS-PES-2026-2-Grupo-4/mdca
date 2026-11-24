from management_service.api.atividades import (
    participacao_atividade_router,
)
from management_service.api.atividades import (
    router as atividades_router,
)
from management_service.api.auditoria import router as auditoria_router
from management_service.api.educandos import (
    responsabilidade_router,
    responsavel_router,
)
from management_service.api.educandos import (
    router as educandos_router,
)
from management_service.api.funcionarios import router as funcionarios_router
from management_service.api.projetos import (
    participacao_projeto_router,
    projeto_router,
)
from management_service.api.projetos import (
    router as financiadores_router,
)

from management_service.api.autenticacao import (
    AuthService
)

__all__ = [
    "auditoria_router",
    "funcionarios_router",
    "educandos_router",
    "responsavel_router",
    "responsabilidade_router",
    "financiadores_router",
    "projeto_router",
    "participacao_projeto_router",
    "atividades_router",
    "participacao_atividade_router",
]
