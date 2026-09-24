from management_service.core.exceptions import (
    ConflictError,
    DatabaseError,
    ManagementServiceError,
    NotFoundError,
    ValidationError,
)


def test_management_service_error() -> None:
    error = ManagementServiceError("Test message", "TEST_CODE", {"key": "value"})
    assert error.message == "Test message"
    assert error.code == "TEST_CODE"
    assert error.details == {"key": "value"}
    assert str(error) == "Test message"


def test_not_found_error() -> None:
    error = NotFoundError("Funcionário", "123.456.789-00")
    assert error.code == "NOT_FOUND"
    assert "Funcionário não encontrado" in error.message
    assert error.details["resource"] == "Funcionário"
    assert error.details["identifier"] == "123.456.789-00"


def test_conflict_error() -> None:
    error = ConflictError("Educando", "987.654.321-00", "CPF já cadastrado")
    assert error.code == "CONFLICT"
    assert "Conflito ao criar Educando" in error.message
    assert error.details["resource"] == "Educando"


def test_validation_error() -> None:
    error = ValidationError("CPF inválido", "cpf")
    assert error.code == "VALIDATION_ERROR"
    assert error.message == "CPF inválido"
    assert error.details["field"] == "cpf"


def test_database_error() -> None:
    original = Exception("Connection refused")
    error = DatabaseError("Erro de conexão", original)
    assert error.code == "DATABASE_ERROR"
    assert "Erro de banco de dados" in error.message
    assert error.details["original_error"] == "Connection refused"
