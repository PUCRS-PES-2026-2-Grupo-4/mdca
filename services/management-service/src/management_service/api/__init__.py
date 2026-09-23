from management_service.api.atividades import (
    participacao_atividade_router,
)
from management_service.api.atividades import (
    router as atividades_router,
)
from management_service.api.educandos import (
    doenca_router,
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

__all__ = [
    "funcionarios_router",
    "educandos_router",
    "responsavel_router",
    "responsabilidade_router",
    "doenca_router",
    "financiadores_router",
    "projeto_router",
    "participacao_projeto_router",
    "atividades_router",
    "participacao_atividade_router",
]
