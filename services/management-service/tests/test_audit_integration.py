"""Real PostgreSQL checks in disposable schemas; opt in with MANAGEMENT_TEST_DATABASE_URL."""

import asyncio
import os
from collections.abc import Generator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier
from typing import Any
from unittest.mock import AsyncMock
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg import sql
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from management_service.api.autenticacao import auth_service
from management_service.db import connection
from management_service.main import app
from management_service.models.audit_policy import AUDIT_POLICIES

MIGRATIONS = Path(__file__).resolve().parents[1] / "src/management_service/db/migrations"
DETAILS = "20261122000000_management_audit_details"
POLICY = "20261122000100_management_audit_field_policy"
CPF = "00123456789"
GUARDIAN = "00987654321"
DatabaseAPI = tuple[TestClient, psycopg.Connection[dict[str, Any]]]


def _user(identifier: int = 7) -> dict[str, Any]:
    return {
        "id": identifier, "username": f"gestao-{identifier}", "email": f"gestao-{identifier}@mdca.org",
        "roles": ["management"], "status": "active",
    }


@pytest.fixture
def database_api(monkeypatch: pytest.MonkeyPatch) -> Generator[DatabaseAPI, None, None]:
    dsn = os.getenv("MANAGEMENT_TEST_DATABASE_URL")
    if not dsn:
        pytest.skip("Defina MANAGEMENT_TEST_DATABASE_URL para um PostgreSQL exclusivo de testes")

    # The schema name is generated here, never taken from the connection URL or user input.
    schema = "management_audit_" + uuid4().hex
    pool = None
    with psycopg.connect(dsn, autocommit=True, row_factory=dict_row) as conn:
        conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
        try:
            conn.execute(sql.SQL("SET search_path TO {}").format(sql.Identifier(schema)))
            for migration in sorted(MIGRATIONS.glob("*.up.sql")):
                with conn.transaction():
                    conn.execute(migration.read_text(encoding="utf-8"))

            pool = ConnectionPool(
                conninfo=dsn, min_size=1, max_size=2, open=True,
                kwargs={"row_factory": dict_row, "options": f"-c search_path={schema}"},
            )
            pool.wait(timeout=10)
            monkeypatch.setattr(connection, "_pool", pool)
            monkeypatch.setattr(auth_service, "validate_token", AsyncMock(return_value=_user()))
            with TestClient(app, headers={"Authorization": "Bearer integration"}) as client:
                yield client, conn
        finally:
            if pool is not None:
                pool.close()
            # Only this fixture's fresh schema is removed; other schemas are untouched.
            conn.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))


def _post(client: TestClient, path: str, payload: dict[str, Any]) -> dict[str, Any]:
    result = client.post(path, json=payload)
    assert result.status_code == 201, result.text
    return result.json()


def _project(client: TestClient, name: str = "Projeto Escola") -> int:
    return _post(client, "/projetos/", {"nome": name, "dataInicio": "2026-01-01"})["id"]


def _educando(**overrides: Any) -> dict[str, Any]:
    return {
        "cpf": CPF, "nome": "Ana Silva", "nascimento": "2013-04-18", "status": "ativo",
        "responsaveis": [{"cpf": GUARDIAN, "nome": "Maria Silva", "vinculo": "Mãe"}],
        "projetoIds": [], **overrides,
    }


def _logs(conn: psycopg.Connection[dict[str, Any]]) -> list[dict[str, Any]]:
    return conn.execute("SELECT * FROM audit_log ORDER BY seq").fetchall()


def test_http_grava_autor_e_descricoes_das_entidades_e_relacoes(database_api: DatabaseAPI) -> None:
    client, conn = database_api
    _post(client, "/financiadores/", {"cnpj": "00123456000199", "nome": "Fundação Escola"})
    project = _project(client)
    activity = _post(client, "/atividades/", {
        "titulo": "Oficina de Robótica", "dataHora": "2026-11-22T14:00:00Z", "projetoId": project,
    })["id"]
    _post(client, "/funcionarios/", {
        "cpf": "00234567890", "nome": "João Professor", "tipo": "voluntario", "projetoIds": [project],
    })
    _post(client, "/educandos/", _educando(projetoIds=[project]))
    _post(client, "/participacoes-atividade/", {"pessoaCpf": CPF, "atividadeId": activity})

    records = _logs(conn)
    assert all(row["actor_id"] == 7 and row["actor_name"] == "gestao-7" for row in records)
    assert all(row["before"] is None and row["after"] is not None for row in records)
    descriptions = {row["entity_type"]: row["description"] for row in records}
    assert descriptions == {
        "financiador": "Fundação Escola", "projeto": "Projeto Escola", "atividade": "Oficina de Robótica",
        "pessoa": "Ana Silva", "funcionario": "João Professor", "educando": "Ana Silva",
        "responsavel": "Maria Silva", "responsabilidade": "Ana Silva — Maria Silva (Mãe)",
        "participacao_pessoa_projeto": "Ana Silva — Projeto Escola",
        "participacao_pessoa_atividade": "Ana Silva — Oficina de Robótica",
    }

    # The role row is updated before pessoa: its persisted label must use the new validated name.
    result = client.put(f"/educandos/{CPF}", json=_educando(
        nome="Ana Souza", observacoes="Atualizado", projetoIds=[project],
    ))
    assert result.status_code == 200, result.text
    edited = conn.execute(
        "SELECT * FROM audit_log WHERE entity_type = 'educando' AND action = 'editado' ORDER BY seq DESC LIMIT 1"
    ).fetchone()
    assert edited is not None and edited["description"] == "Ana Souza"
    assert edited["before"]["observacoes"] is None
    assert edited["after"]["observacoes"] == "Atualizado"


def test_put_preserva_vinculos_iguais_e_registra_apenas_diferencas(database_api: DatabaseAPI) -> None:
    client, conn = database_api
    first, kept, added = (_project(client, name) for name in ("Primeiro", "Mantido", "Novo"))
    payload = _educando(projetoIds=[first, kept])
    _post(client, "/educandos/", payload)
    conn.execute("DELETE FROM audit_log")

    result = client.put(f"/educandos/{CPF}", json=payload)
    assert result.status_code == 200, result.text
    assert _logs(conn) == []

    payload = {**payload, "responsaveis": [{"cpf": GUARDIAN, "nome": "Maria Silva", "vinculo": "Avó"}]}
    assert client.put(f"/educandos/{CPF}", json=payload).status_code == 200
    records = _logs(conn)
    assert [(row["entity_type"], row["action"]) for row in records] == [("responsabilidade", "editado")]
    assert records[0]["before"]["vinculo"] == "Mãe"
    assert records[0]["after"]["vinculo"] == "Avó"
    conn.execute("DELETE FROM audit_log")

    assert client.put(f"/educandos/{CPF}", json={**payload, "projetoIds": [kept, added]}).status_code == 200
    records = _logs(conn)
    assert {(row["entity_type"], row["entity_id"], row["action"]) for row in records} == {
        ("participacao_pessoa_projeto", f"{CPF}:{first}", "excluido"),
        ("participacao_pessoa_projeto", f"{CPF}:{added}", "criado"),
    }


@pytest.mark.parametrize("suffix", ["", ".0"])
def test_delete_exige_motivo_e_nao_o_propaga_a_outro_tipo_com_mesmo_id(database_api: DatabaseAPI, suffix: str) -> None:
    client, conn = database_api
    project = _project(client)
    activity = _post(client, "/atividades/", {
        "titulo": "Oficina", "dataHora": "2026-11-22T14:00:00Z", "projetoId": project,
    })["id"]
    assert project == activity
    _post(client, "/educandos/", _educando(projetoIds=[project]))
    conn.execute("DELETE FROM audit_log")

    assert client.delete(f"/projetos/{project}").status_code == 400
    assert client.delete(f"/projetos/{project}", params={"reason": "  "}).status_code == 400
    assert _logs(conn) == []
    result = client.delete(f"/projetos/{project}{suffix}", params={"reason": "  Projeto encerrado  "})
    assert result.status_code == 204, result.text
    records = _logs(conn)
    target = next(row for row in records if row["entity_type"] == "projeto")
    assert target["action"] == "excluido"
    assert target["reason"] == "Projeto encerrado"
    assert target["description"] == "Projeto Escola"
    assert target["before"]["id"] == project and target["after"] is None
    dependent = next(row for row in records if row["entity_type"] == "atividade")
    assert dependent["action"] == "editado" and dependent["reason"] is None
    assert dependent["description"] == "Oficina"
    assert dependent["before"]["projeto_id"] == project and dependent["after"]["projeto_id"] is None
    assert all(row["reason"] is None for row in records if row["entity_type"] != "projeto")
    assert all(row["actor_id"] == 7 for row in records)


def test_falha_posterior_desfaz_entidades_e_logs_na_mesma_transacao(database_api: DatabaseAPI) -> None:
    client, conn = database_api
    result = client.post("/educandos/", json=_educando(projetoIds=[999999]))
    assert result.status_code == 422, result.text
    for table in ("pessoa", "educando", "responsavel", "responsabilidade", "audit_log"):
        count = conn.execute(sql.SQL("SELECT COUNT(*) AS count FROM {}").format(sql.Identifier(table))).fetchone()
        assert count is not None and count["count"] == 0, table


def test_consulta_real_filtra_dominio_entidade_periodo_e_totais(database_api: DatabaseAPI) -> None:
    client, conn = database_api
    payload = _educando(responsaveis=[])
    _post(client, "/educandos/", payload)
    assert client.put(f"/educandos/{CPF}", json={**payload, "observacoes": "Nova observação"}).status_code == 200
    assert client.delete(f"/educandos/{CPF}", params={"reason": "Cadastro duplicado"}).status_code == 204
    _post(client, "/educandos/", _educando(cpf="00345678901", nome="Outra Pessoa", responsaveis=[]))
    for action, timestamp in (
        ("criado", "2026-11-22T01:30:00+00:00"),
        ("editado", "2026-11-22T13:30:00+00:00"),
        ("excluido", "2026-11-23T01:30:00+00:00"),
    ):
        conn.execute(
            "UPDATE audit_log SET created_at = %s::timestamptz WHERE entity_type = 'educando' AND entity_id = %s AND action = %s",
            (timestamp, CPF, action),
        )
    conn.execute(
        """
        INSERT INTO audit_log (domain, entity_type, entity_id, action, description, after, created_at)
        VALUES ('financeiro', 'educando', %s, 'editado', 'Ana financeira', '{"nome":"Ana financeira"}',
                '2026-11-22T15:00:00+00:00');
        """,
        (CPF,),
    )
    previous = len(_logs(conn))
    result = client.get("/audit-log/search", params={
        "entityType": "educando", "entityId": CPF, "from": "2026-11-22", "to": "2026-11-22",
        "action": "editado", "search": "ANA",
    })
    assert result.status_code == 200, result.text
    body = result.json()
    assert body["count"] == 1
    assert body["totals"]["editado"] == 1 and body["totals"]["excluido"] == 1
    assert body["totals"]["criado"] == 0
    assert body["entries"][0]["entity"]["id"] == CPF
    assert body["entries"][0]["entity"]["domain"] == "gestao"
    assert body["entries"][0]["entity"]["deleted"] is True
    assert body["entries"][0]["at"] == "2026-11-22T10:30:00-03:00"
    all_entries = client.get("/audit-log/search").json()["entries"]
    assert all(entry["entity"]["domain"] == "gestao" for entry in all_entries)
    assert all(entry["entity"]["description"] != "Ana financeira" for entry in all_entries)
    assert len(_logs(conn)) == previous  # Read/auth checks do not generate audit writes.


def test_requisicoes_concorrentes_e_pool_nao_misturam_autores(
    database_api: DatabaseAPI, monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, conn = database_api
    barrier = Barrier(2)

    async def validate(token: str) -> dict[str, Any]:
        # Both requests share the TestClient event loop: wait off it.
        await asyncio.to_thread(barrier.wait, 10)
        return _user(int(token))

    monkeypatch.setattr(auth_service, "validate_token", validate)

    def create(identifier: int, cpf: str) -> None:
        result = client.post("/funcionarios/", json={"cpf": cpf, "nome": f"Pessoa {identifier}"},
                             headers={"Authorization": f"Bearer {identifier}"})
        assert result.status_code == 201, result.text

    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [executor.submit(create, 7, CPF), executor.submit(create, 8, "00345678901")]
        for future in futures:
            future.result(timeout=15)
    records = _logs(conn)
    assert len(records) == 4
    assert all(row["actor_id"] == (7 if row["entity_id"] == CPF else 8) for row in records)
    with connection.get_cursor(commit=False) as cursor:
        cursor.execute("SELECT current_setting('app.actor_id', true) AS actor")
        assert cursor.fetchone()["actor"] in (None, "")


def test_down_up_preservam_historico_funcao_compartilhada_e_trigger_alheio(database_api: DatabaseAPI) -> None:
    client, conn = database_api
    _post(client, "/atividades/", {"titulo": "Oficina", "dataHora": "2026-11-22T14:00:00Z"})
    conn.execute("CREATE TABLE unrelated_financial_probe (id integer PRIMARY KEY, name text)")
    conn.execute("""
        CREATE TRIGGER unrelated_financial_trigger AFTER INSERT ON unrelated_financial_probe
        FOR EACH ROW EXECUTE FUNCTION audit_log_capture_v1('financeiro', 'transaction', 'id');
    """)
    conn.execute("INSERT INTO unrelated_financial_probe VALUES (1, 'Preservado')")
    initial = _logs(conn)
    shared = conn.execute("SELECT pg_get_functiondef('audit_log_capture_v1()'::regprocedure) AS definition").fetchone()
    for migration, direction, function in (
        (POLICY, "down", "management_audit_capture_v2"),
        (DETAILS, "down", "audit_log_capture_v1"),
        (DETAILS, "up", "management_audit_capture_v2"),
        (POLICY, "up", "management_audit_capture_v3"),
    ):
        with conn.transaction():
            conn.execute((MIGRATIONS / f"{migration}.{direction}.sql").read_text(encoding="utf-8"))
        bindings = conn.execute("""
            SELECT t.tgname, p.proname FROM pg_trigger t
            JOIN pg_proc p ON p.oid = t.tgfoid
            JOIN pg_class c ON c.oid = t.tgrelid
            WHERE c.relnamespace = current_schema()::regnamespace AND NOT t.tgisinternal;
        """).fetchall()
        management = [row for row in bindings if row["tgname"].startswith("audit_")]
        assert len(management) == 10 and all(row["proname"] == function for row in management)
        unrelated = next(row for row in bindings if row["tgname"] == "unrelated_financial_trigger")
        assert unrelated["proname"] == "audit_log_capture_v1"
        assert _logs(conn) == initial
        assert conn.execute("SELECT pg_get_functiondef('audit_log_capture_v1()'::regprocedure) AS definition").fetchone() == shared

    conn.execute("INSERT INTO pessoa (cpf, nome) VALUES ('00000000001', NULL)")
    fallback = _logs(conn)[-1]
    assert fallback["description"] == "pessoa #00000000001"
    assert fallback["actor_id"] is None
    assert fallback["action"] == "criado"


def test_captura_seleciona_campos_antes_de_persistir_e_ignora_update_tecnico(database_api: DatabaseAPI) -> None:
    client, conn = database_api
    # Colunas futuras não entram no histórico sem uma decisão explícita na política.
    conn.execute("ALTER TABLE projeto ADD COLUMN cache_interno text, ADD COLUMN updated_at timestamptz")
    project = _project(client)
    created = _logs(conn)[-1]
    fields = set(AUDIT_POLICIES['projeto'].tracked_columns)
    assert set(created['after']) == fields
    conn.execute('UPDATE projeto SET cache_interno = %s, updated_at = now() WHERE id = %s', ('segredo', project))
    assert _logs(conn) == [created]
    conn.execute('UPDATE projeto SET nome = %s, cache_interno = %s WHERE id = %s', ('Novo nome', 'outro segredo', project))
    edited = _logs(conn)[-1]
    assert edited['action'] == 'editado'
    assert set(edited['before']) == set(edited['after']) == fields
    assert edited['before']['nome'] == 'Projeto Escola'
    assert edited['after']['nome'] == 'Novo nome'
    assert client.delete(f'/projetos/{project}', params={'reason': 'Teste'}).status_code == 204
    deleted = _logs(conn)[-1]
    assert set(deleted['before']) == fields and deleted['after'] is None
    assert deleted['reason'] == 'Teste'


def test_cada_tabela_tem_politica_valida_para_as_colunas_reais(database_api: DatabaseAPI) -> None:
    _, conn = database_api
    for table, policy in AUDIT_POLICIES.items():
        columns = conn.execute(
            'SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = %s',
            (table,),
        ).fetchall()
        assert set(policy.tracked_columns) == {column['column_name'] for column in columns}


def test_gatilho_rejeita_acao_fora_do_enum_sem_gravar_dados(database_api: DatabaseAPI) -> None:
    _, conn = database_api
    with pytest.raises(psycopg.errors.RaiseException), conn.transaction():
        conn.execute("SELECT set_config('app.entity_type', 'pessoa', true), set_config('app.entity_id', %s, true), set_config('app.action', 'update', true)", (CPF,))
        conn.execute('INSERT INTO pessoa (cpf, nome) VALUES (%s, %s)', (CPF, 'Não persistir'))
    assert conn.execute('SELECT * FROM pessoa').fetchall() == []
    assert _logs(conn) == []
