from contextlib import asynccontextmanager
import json
from collections.abc import Awaitable, Callable
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from management_service.core.config import settings
from pydantic import BaseModel, ConfigDict, Field

security = HTTPBearer(auto_error=False)

class User(BaseModel):
    """User returned by auth-service; malformed responses must not authorize access."""

    model_config = ConfigDict(strict=True)

    id: int = Field(gt=0)
    username: str
    email: str
    roles: list[str]
    status: str

class AuthService:
    def __init__(self, base_url: str):
        self.base_url = base_url
        self.client: httpx.AsyncClient | None = None

    async def start(self):
        # Pool de conexões assíncronas reutilizáveis
        self.client = httpx.AsyncClient(
            base_url=self.base_url,
            # Limite rígido para evitar cascata de atrasos; a conexão nunca espera mais de 1 s.
            timeout=httpx.Timeout(
                settings.auth_timeout_seconds, connect=min(settings.auth_timeout_seconds, 1.0),
            ),
            limits=httpx.Limits(max_keepalive_connections=20, max_connections=100)
        )

    async def stop(self):
        if self.client:
            await self.client.aclose()

    async def validate_token(self, token: str) -> dict:
        if not self.client:
            raise RuntimeError("AuthService não foi inicializado.")

        response = await self.client.get(
            "/api/v1/me",
            headers={"Authorization": f"Bearer {token}"}
        )
        if response.status_code == status.HTTP_401_UNAUTHORIZED:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token recusado pelo serviço de autenticação.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        if response.status_code != status.HTTP_200_OK:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Falha na comunicação com o serviço de autenticação.",
            )

        return response.json()

auth_service = AuthService(base_url=settings.auth_api_url)

# @asynccontextmanager
# async def lifespan(app: FastAPI):
#     await auth_service.start()
#     yield
#     await auth_service.stop()

async def verificar_usuario(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> User:
    """Validates the token in auth-service; like the financial-service, only `active` users pass."""
    # Like the financial-service: no header, non-Bearer scheme or blank token is 401 before auth-service.
    # HTTPBearer keeps the whitespace after "Bearer ": strip the ends like auth-service, refuse "abc def".
    token = (credentials.credentials if credentials else "").strip()
    if len(token.split()) != 1:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de acesso ausente ou inválido.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_payload = await auth_service.validate_token(token)
    user = User.model_validate(user_payload)
    if user.status != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Usuário inativo ou bloqueado.")
    return user


def exigir_perfil(*perfis: str) -> Callable[[User], Awaitable[User]]:
    """Like the financial-service's RequireAnyRole: 403 unless the user has one of `perfis`."""

    async def verificar_perfil(user: Annotated[User, Depends(verificar_usuario)]) -> User:
        if not any(perfil in user.roles for perfil in perfis):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Usuário sem permissão para esta operação.",
            )
        return user

    return verificar_perfil


verificar_gestao = exigir_perfil("management", "admin")
