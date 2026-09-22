import os
import json
from datetime import date, datetime
from decimal import Decimal
    import psycopg
    from psycopg.rows import dict_row
    PSYCOPG_VERSION = 3
except ImportError:
    try:
        import psycopg2
        import psycopg2.extras
        PSYCOPG_VERSION = 2
    except ImportError:
        PSYCOPG_VERSION = 0


def get_connection():
    """
    Retorna uma conexão configurada com o PostgreSQL usando psycopg (v3) ou psycopg2.
    Utiliza variáveis de ambiente com valores padrão alinhados ao docker-compose.yml.
    """
    if PSYCOPG_VERSION == 0:
        raise ImportError(
            "Nenhuma biblioteca psycopg foi encontrada. "
            "Instale com 'pip install psycopg[binary]' ou 'pip install psycopg2-binary'."
        )

    host = os.environ.get("POSTGRES_HOST", "localhost")
    port = os.environ.get("POSTGRES_PORT", "5432")
    user = os.environ.get("POSTGRES_USER", "user")
    password = os.environ.get("POSTGRES_PASSWORD", "password")
    dbname = os.environ.get("POSTGRES_DB", "mydb")

    if PSYCOPG_VERSION == 3:
        # Psycopg 3
        conn = psycopg.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            dbname=dbname,
            row_factory=dict_row
        )
        return conn
    else:
        # Psycopg 2
        conn = psycopg2.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            dbname=dbname,
            cursor_factory=psycopg2.extras.RealDictCursor
        )
        return conn


def json_serial(obj):
    """Função para serializar objetos que não são suportados nativamente pelo json."""
    if isinstance(obj, (datetime, date)):
        return obj.isoformat()
    if isinstance(obj, Decimal):
        return float(obj)
    raise TypeError(f"Tipo {type(obj)} não é serializável")


def to_json(data):
    """Converte um dicionário ou lista de dicionários para uma string JSON."""
    if data is None:
        return "{}"
    return json.dumps(data, default=json_serial, ensure_ascii=False)
