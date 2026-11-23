from typing import Any


class ManagementServiceError(Exception):
    def __init__(self, message: str, code: str = "INTERNAL_ERROR", details: dict[str, Any] | None = None):
        self.message = message
        self.code = code
        self.details = details or {}
        super().__init__(message)


class NotFoundError(ManagementServiceError):
    def __init__(self, resource: str, identifier: str):
        super().__init__(
            message=f"{resource} não encontrado: {identifier}",
            code="NOT_FOUND",
            details={"resource": resource, "identifier": identifier},
        )


class ConflictError(ManagementServiceError):
    def __init__(self, resource: str, identifier: str, detail: str = ""):
        super().__init__(
            message=f"Conflito ao criar {resource}: {identifier}. {detail}",
            code="CONFLICT",
            details={"resource": resource, "identifier": identifier},
        )


class ValidationError(ManagementServiceError):
    def __init__(self, message: str, field: str | None = None):
        super().__init__(
            message=message,
            code="VALIDATION_ERROR",
            details={"field": field} if field else {},
        )


class ReferenciaInvalidaError(ManagementServiceError):
    """O corpo aponta para algo que não existe (financiador, projeto...). Vira 422."""

    def __init__(self, resource: str, identifier: str):
        super().__init__(
            message=f"{resource} não encontrado: {identifier}",
            code="INVALID_REFERENCE",
            details={"resource": resource, "identifier": identifier},
        )


class ParticipacaoNaoPermitidaError(ManagementServiceError):
    """A pessoa existe, mas a regra não deixa ela participar da atividade. Vira 422."""

    def __init__(self, message: str):
        super().__init__(message=message, code="NOT_ALLOWED")


class DatabaseError(ManagementServiceError):
    def __init__(self, message: str, original_error: Exception | None = None):
        super().__init__(
            message=f"Erro de banco de dados: {message}",
            code="DATABASE_ERROR",
            details={"original_error": str(original_error)} if original_error else {},
        )
