from collections.abc import Generator
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from management_service.main import app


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
def client() -> Generator[TestClient, None, None]:
    with TestClient(app) as client:
        yield client


@pytest.fixture
def mock_db_connection() -> Generator[MagicMock, None, None]:
    with patch("management_service.db.connection.get_cursor") as mock:
        cursor_mock = MagicMock()
        mock.return_value.__enter__.return_value = cursor_mock
        yield cursor_mock


@pytest.fixture
def sample_pessoa_data() -> dict[str, str]:
    return {
        "cpf": "123.456.789-00",
        "nascimento": "1990-01-01",
        "raca": "Branca",
        "estado_civil": "Solteiro",
        "nome": "João Silva",
        "sexo": "Masculino",
        "telefone_fixo": "11 1234-5678",
        "celular": "11 91234-5678",
        "email": "joao@email.com",
        "identidade_rg": "12.345.678-9",
        "identidade_emissao": "2010-01-01",
        "identidade_orgao": "SSP/SP",
        "pis": "123.45678.90-1",
        "endereco_cep": "01234-567",
        "endereco_bairro": "Centro",
        "endereco_numero": "100",
        "nome_pai": "José Silva",
        "nome_mae": "Maria Silva",
        "escolaridade_nivel": "Superior",
        "escolaridade_instituicao": "USP",
        "escolaridade_curso": "Engenharia",
    }


@pytest.fixture
def sample_funcionario_data() -> dict[str, str]:
    return {
        "tipo": "clt",
        "cnpj": "12.345.678/0001-90",
        "ctps": "1234567/SP",
    }


@pytest.fixture
def sample_educando_data() -> dict[str, Any]:
    return {
        "status": "ativo",
        "data_ingresso": "2024-02-01",
        "observacoes": "Acompanhamento inicial",
        "situacao_socioeconomica": "Vulnerável",
        "num_pessoas_familia": 4,
        "renda_familiar": "1500.00",
        "programa_transferencia": "Bolsa Família",
        "tipo_moradia": "Alugada",
        "motivo_ingresso": "Indicação social",
    }


@pytest.fixture
def sample_responsavel_data() -> dict[str, str]:
    return {
        "cpf": "987.654.321-00",
        "nome": "Maria Silva",
        "rg": "98.765.432-1",
        "profissao": "Professora",
        "tipo_trabalho": "CLT",
        "local_trabalho": "Escola Municipal",
        "telefone_trabalho": "11 98765-4321",
        "escolaridade": "Superior",
    }


@pytest.fixture
def sample_financiador_data() -> dict[str, str]:
    return {
        "cnpj": "12.345.678/0001-90",
        "representante": "Carlos Santos",
        "telefone": "11 1111-1111",
        "nome": "Fundação ABC",
        "endereco_cep": "01234-567",
        "endereco_bairro": "Centro",
        "endereco_numero": "200",
    }


@pytest.fixture
def sample_projeto_data() -> dict[str, Any]:
    return {
        "nome": "Projeto Teste",
        "data_inicio": "2024-01-01",
        "data_fim": "2024-12-31",
        "tipo": "Educacional",
        "financiador_cnpj": "12.345.678/0001-90",
    }


@pytest.fixture
def sample_atividade_data() -> dict[str, Any]:
    return {
        "titulo": "Oficina de Matemática",
        "data_hora": "2024-03-15T14:00:00",
        "projeto_id": 1,
    }
