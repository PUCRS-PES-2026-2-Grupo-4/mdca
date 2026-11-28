from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from management_service.api import (
    atividades_router,
    auditoria_router,
    educandos_router,
    financiadores_router,
    funcionarios_router,
    participacao_atividade_router,
    participacao_projeto_router,
    projeto_router,
    responsabilidade_router,
    responsavel_router,
)
from management_service.api.autenticacao import verificar_usuario
from management_service.core.audit import audit_actor
from management_service.core.config import settings
from management_service.core.exceptions import (
    ManagementServiceError,
)
from management_service.core.logging import configure_logging, get_logger
from management_service.db.connection import close_pool
from management_service.api.autenticacao import auth_service

configure_logging()
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    logger.info("application_startup")
    await auth_service.start()
    yield
    await auth_service.stop()
    logger.info("application_shutdown")
    close_pool()


app = FastAPI(
    title="Management Service",
    description="API para gerenciamento de educandos, funcionários, projetos e atividades",
    version="1.0.0",
    lifespan=lifespan,
    dependencies=[Depends(audit_actor)],
)



app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Contrato (docs/api/gestao-rotas.md): todo erro é `{ "error": "mensagem" }`.
STATUS_POR_CODIGO = {
    "VALIDATION_ERROR": 400,
    "NOT_FOUND": 404,
    "CONFLICT": 409,
    "INVALID_REFERENCE": 422,
    "NOT_ALLOWED": 422,
}
MENSAGEM_ERRO_INTERNO = "Erro interno do servidor."


def _erro(status_code: int, mensagem: str, headers: dict[str, str] | None = None) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"error": mensagem}, headers=headers)


def _mensagem_de_validacao(exc: RequestValidationError) -> str:
    partes = []
    for erro in exc.errors():
        campo = ".".join(str(parte) for parte in erro["loc"] if parte not in ("body", "query", "path"))
        mensagem = str(erro["msg"]).removeprefix("Value error, ")
        partes.append(f"{campo}: {mensagem}" if campo else mensagem)
    return "; ".join(partes) or "Requisição inválida."


@app.exception_handler(ManagementServiceError)
async def management_service_exception_handler(request: Request, exc: ManagementServiceError) -> JSONResponse:
    status_code = STATUS_POR_CODIGO.get(exc.code, 500)
    if status_code == 500:
        logger.error("erro_interno", code=exc.code, message=exc.message, details=exc.details)
        return _erro(500, MENSAGEM_ERRO_INTERNO)
    return _erro(status_code, exc.message)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    return _erro(400, _mensagem_de_validacao(exc))


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    return _erro(exc.status_code, str(exc.detail), exc.headers)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    # Nunca devolve detalhes internos (ex.: mensagens do Postgres) para o cliente.
    logger.exception("erro_nao_tratado", path=request.url.path)
    return _erro(500, MENSAGEM_ERRO_INTERNO)


@app.get("/health", tags=["Health"])
async def health_check() -> dict[str, str]:
    return {"status": "healthy", "service": "management-service"}


app.include_router(funcionarios_router)
app.include_router(educandos_router)
app.include_router(responsavel_router)
app.include_router(responsabilidade_router)
app.include_router(financiadores_router)
app.include_router(projeto_router)
app.include_router(participacao_projeto_router)
app.include_router(atividades_router)
app.include_router(participacao_atividade_router)
app.include_router(auditoria_router)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "management_service.main:app",
        host=settings.app_host,
        port=settings.app_port,
        reload=True,
    )
