"""Authenticate management writes and audit reads through the auth-service /api/v1/me."""

import asyncio
import json
import urllib.error
import urllib.request
from http.client import HTTPException as HTTPClientError

from fastapi import HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from management_service.core.config import settings
from management_service.core.logging import get_logger

logger = get_logger(__name__)

UNAUTHENTICATED = "token de acesso ausente ou inválido"
UNAVAILABLE = "serviço de autenticação indisponível"


class User(BaseModel):
    """User returned by auth-service; malformed responses must not authorize access."""

    model_config = ConfigDict(strict=True)

    id: int = Field(gt=0)
    username: str
    email: str
    roles: list[str]
    status: str


def verify(authorization: str) -> User:
    try:
        request = urllib.request.Request(
            f"{settings.auth_api_url.rstrip('/')}/api/v1/me",
            headers={"Authorization": authorization, "Accept": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=settings.auth_timeout_seconds) as response:
            if response.status != 200:
                logger.warning("auth_unavailable", status=response.status)
                raise HTTPException(status_code=503, detail=UNAVAILABLE)
            return User.model_validate(json.load(response))
    except urllib.error.HTTPError as error:
        if error.code == 401:
            raise HTTPException(status_code=401, detail=UNAUTHENTICATED) from error
        logger.warning("auth_unavailable", status=error.code)
        raise HTTPException(status_code=503, detail=UNAVAILABLE) from error
    except (OSError, ValueError, HTTPClientError) as error:
        # Do not expose the response body, token or transport details to the caller.
        logger.warning("auth_unavailable", error_type=type(error).__name__)
        raise HTTPException(status_code=503, detail=UNAVAILABLE) from error


async def authorize_management(request: Request) -> User:
    """Require an active management/admin user, including on protected reads."""
    authorization = request.headers.get("Authorization", "")
    if not authorization.startswith("Bearer ") or not authorization[len("Bearer ") :].strip():
        raise HTTPException(status_code=401, detail=UNAUTHENTICATED)

    user = await asyncio.to_thread(verify, authorization)
    if user.status != "active":
        raise HTTPException(status_code=403, detail="usuário inativo ou bloqueado")
    if not any(role in ("admin", "management") for role in user.roles):
        raise HTTPException(status_code=403, detail="acesso negado")
    return user


async def authorize_write(request: Request) -> User | None:
    # Entity reads are also used by the financial-service's project resolver.
    # The audit router explicitly requires authorize_management on its GET route.
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return None
    return await authorize_management(request)
