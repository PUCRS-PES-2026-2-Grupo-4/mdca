"""Audit context for the shared `audit_log` trigger (migration 20261119000000).

Each request records who is calling in a context variable; `get_cursor(commit=True)`
copies it into transaction-local settings (`set_config(..., true)`) before the
write, so the trigger can store the actor next to the row's before/after.

The management-service has no authentication of its own: the actor comes from the
Bearer token the frontend already sends, verified by the auth-service
(`GET /api/v1/me`, the same check the financial-service makes). It is best-effort:
no token, an invalid one or the auth-service down never blocks the request; the
change is still recorded, with actor NULL.
"""

from __future__ import annotations

import asyncio
import json
import urllib.error
import urllib.request
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Any

from fastapi import Request

from management_service.core.config import settings
from management_service.core.logging import get_logger

logger = get_logger(__name__)


@dataclass(frozen=True)
class Actor:
    id: int
    name: str
    email: str


@dataclass(frozen=True)
class AuditContext:
    actor: Actor | None = None
    action: str = ""
    reason: str = ""
    entity_id: str = ""


_current: ContextVar[AuditContext] = ContextVar("audit_context", default=AuditContext())

_SET_CONTEXT_SQL = """
SELECT
    set_config('app.actor_id', %s, true),
    set_config('app.actor_name', %s, true),
    set_config('app.actor_email', %s, true),
    set_config('app.action', %s, true),
    set_config('app.reason', %s, true),
    set_config('app.entity_id', %s, true)
"""


def current() -> AuditContext:
    return _current.get()


def set_context(context: AuditContext) -> None:
    _current.set(context)


def apply(cur: Any) -> None:
    """Sets the current context as transaction-local settings on the cursor's transaction."""
    context = _current.get()
    actor = context.actor
    cur.execute(
        _SET_CONTEXT_SQL,
        (
            str(actor.id) if actor else "",
            actor.name if actor else "",
            actor.email if actor else "",
            context.action,
            context.reason,
            context.entity_id,
        ),
    )


def _verify(authorization: str) -> Actor | None:
    request = urllib.request.Request(
        f"{settings.auth_api_url.rstrip('/')}/api/v1/me",
        headers={"Authorization": authorization, "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=settings.auth_timeout_seconds) as response:
            user = json.load(response)
    except urllib.error.HTTPError as erro:
        if erro.code != 401:
            logger.warning("audit_actor_unverified", status=erro.code)
        return None
    except (urllib.error.URLError, TimeoutError, ValueError) as erro:
        logger.warning("audit_actor_unverified", error=str(erro))
        return None
    try:
        return Actor(id=int(user["id"]), name=str(user.get("username", "")), email=str(user.get("email", "")))
    except (KeyError, TypeError, ValueError):
        return None


async def audit_actor(request: Request) -> None:
    """Global dependency: identifies the caller of a write.

    Async on purpose: it runs in the request's task, so the context variable it sets
    is copied into the worker thread of the (sync) endpoint and its services.
    """
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return
    authorization = request.headers.get("Authorization", "")
    actor = None
    if authorization.startswith("Bearer ") and authorization[len("Bearer ") :].strip():
        actor = await asyncio.to_thread(_verify, authorization)
    set_context(AuditContext(actor=actor))
