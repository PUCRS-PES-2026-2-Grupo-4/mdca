from collections.abc import Generator
from datetime import date, datetime
from decimal import Decimal
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from management_service.api.autenticacao import User, verificar_usuario
from management_service.main import app

USUARIO = User(id=1, username="gestao", email="gestao@mdca.org", roles=["management"], status="active")


@pytest.fixture
def mock_settings() -> Generator[MagicMock, None, None]:
    with patch("management_service.core.config.settings") as mock:
        mock.postgres_host = "localhost"
        mock.postgres_port = 5432
        mock.postgres_user = "test"
        mock.postgres_password = "test"
        mock.postgres_db = "testdb"
        mock.app_host = "0.0.0.0"
        mock.app_port = 8081
        mock.log_level = "DEBUG"
        yield mock


@pytest.fixture
def usuario() -> Generator[User, None, None]:
    """Authenticate every request as USUARIO without calling auth-service."""
    app.dependency_overrides[verificar_usuario] = lambda: USUARIO
    yield USUARIO
    app.dependency_overrides.pop(verificar_usuario, None)


@pytest.fixture
def client(usuario: User) -> Generator[TestClient, None, None]:
    with TestClient(app) as client:
        yield client


@pytest.fixture
def unauthenticated_client() -> Generator[TestClient, None, None]:
    """Exercise the real authentication dependency without a token or auth-service stub."""
    with TestClient(app) as client:
        yield client


# ---- Corpos enviados pelo frontend (camelCase, como no contrato) ----


@pytest.fixture
def funcionario_payload() -> dict[str, Any]:
    return {
        "cpf": "123.456.789-00",
        "nome": "João Silva",
        "email": "joao@email.com",
        "celular": "51 91234-5678",
        "escolaridadeNivel": "Superior",
        "tipo": "pj",
        "cnpj": "12.345.678/0001-90",
        "ctps": None,
        "projetoIds": [1, 2],
    }


@pytest.fixture
def educando_payload() -> dict[str, Any]:
    return {
        "cpf": "11122233344",
        "nome": "Maria Souza",
        "nascimento": "2013-04-18",
        "celular": "51 99999-8888",
        "status": "ativo",
        "dataIngresso": "2026-03-10",
        "observacoes": "Asma",
        "rendaFamiliar": "1850.50",
        "numPessoasFamilia": 4,
        "responsaveis": [
            {"cpf": "555.666.777-88", "nome": "Joana Souza", "vinculo": "Mãe"},
        ],
        "projetoIds": [3],
    }


@pytest.fixture
def projeto_payload() -> dict[str, Any]:
    return {
        "nome": "Tecnologia na Escola",
        "tipo": "Projeto",
        "dataInicio": "2026-03-01",
        "dataFim": "2026-12-15",
        "financiadorCnpj": "12.345.678/0001-90",
    }


# ---- Linhas como os services devolvem (snake_case, vindas do banco) ----


@pytest.fixture
def funcionario_row() -> dict[str, Any]:
    return {
        "cpf": "12345678900",
        "nome": "João Silva",
        "email": "joao@email.com",
        "celular": "51 91234-5678",
        "escolaridade_nivel": "Superior",
        "tipo": "pj",
        "cnpj": "12345678000190",
        "ctps": None,
        "projetos": [{"id": 1, "nome": "Esporte"}, {"id": 2, "nome": "Reforço"}],
    }


@pytest.fixture
def educando_row() -> dict[str, Any]:
    return {
        "cpf": "11122233344",
        "nome": "Maria Souza",
        "nascimento": date(2013, 4, 18),
        "celular": "51 99999-8888",
        "status": "ativo",
        "data_ingresso": date(2026, 3, 10),
        "observacoes": "Asma",
        "renda_familiar": Decimal("1850.50"),
        "num_pessoas_familia": 4,
        "responsaveis": [{"cpf": "55566677788", "nome": "Joana Souza", "vinculo": "Mãe"}],
        "projetos": [{"id": 3, "nome": "Tecnologia"}],
    }


@pytest.fixture
def projeto_row() -> dict[str, Any]:
    return {
        "id": 12,
        "nome": "Tecnologia na Escola",
        "tipo": "Projeto",
        "data_inicio": date(2026, 3, 1),
        "data_fim": date(2026, 12, 15),
        "situacao": "em_andamento",
        "financiador_cnpj": "12345678000190",
        "financiador_nome": "Fundação ABC",
        "total_participantes": 35,
    }


@pytest.fixture
def atividade_row() -> dict[str, Any]:
    return {
        "id": 301,
        "titulo": "Oficina de robótica",
        "data_hora": datetime(2026, 10, 5, 14, 0),
        "projeto_id": None,
        "projeto_nome": None,
        "total_participantes": 22,
        "total_presentes": 18,
    }
