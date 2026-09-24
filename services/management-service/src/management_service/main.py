from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from management_service.api import (
    atividades_router,
    doenca_router,
    educandos_router,
    financiadores_router,
    funcionarios_router,
    participacao_atividade_router,
    participacao_projeto_router,
    projeto_router,
    responsabilidade_router,
    responsavel_router,
)
from management_service.core.config import settings
from management_service.core.exceptions import (
    ManagementServiceError,
)
from management_service.core.logging import configure_logging, get_logger
from management_service.db.connection import close_pool

configure_logging()
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    logger.info("application_startup")
    yield
    logger.info("application_shutdown")
    close_pool()


app = FastAPI(
    title="Management Service",
    description="API para gerenciamento de educandos, funcionários, projetos e atividades",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(ManagementServiceError)
async def management_service_exception_handler(request: Request, exc: ManagementServiceError) -> JSONResponse:
    status_code = {
        "NOT_FOUND": 404,
        "CONFLICT": 409,
        "VALIDATION_ERROR": 422,
        "DATABASE_ERROR": 500,
    }.get(exc.code, 500)

    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
            }
        },
    )


@app.get("/health", tags=["Health"])
async def health_check() -> dict[str, str]:
    return {"status": "healthy", "service": "management-service"}


app.include_router(funcionarios_router)
app.include_router(educandos_router)
app.include_router(responsavel_router)
app.include_router(responsabilidade_router)
app.include_router(doenca_router)
app.include_router(financiadores_router)
app.include_router(projeto_router)
app.include_router(participacao_projeto_router)
app.include_router(atividades_router)
app.include_router(participacao_atividade_router)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "management_service.main:app",
        host=settings.app_host,
        port=settings.app_port,
        reload=True,
    )
