"""Persistência tipada, política SQL e compatibilidade com o contrato financeiro."""

import re
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import pytest
from pydantic import ValidationError
from test_auditoria_service import row

from management_service.models.audit_policy import AUDIT_POLICIES
from management_service.models.auditoria import AuditAction, AuditLogRecord

SERVICE = Path(__file__).resolve().parents[1]
MIGRATION = SERVICE / 'src/management_service/db/migrations/20261122000100_management_audit_field_policy.up.sql'


def test_persistencia_separa_uuid_sequencia_e_dados_originais_da_resposta() -> None:
    record = AuditLogRecord.model_validate(row(
        before=None, after='{"renda_familiar":1234567890123456.78}',
    ))
    assert record.id == UUID('69e058b2-08cf-4b57-b43a-7c2941dc01e7')
    assert record.seq == 3
    assert record.action is AuditAction.UPDATE
    assert record.before is None
    assert record.after == {'renda_familiar': Decimal('1234567890123456.78')}
    assert 'deleted' not in record.model_fields
    assert 'changes' not in record.model_fields
    assert record.created_at.utcoffset().total_seconds() == 0


@pytest.mark.parametrize('overrides', [
    {'action': 'update'}, {'action': 'inventada'}, {'domain': 'financeiro'},
    {'id': 'nao-e-uuid'}, {'before': '[1,2]'},
])
def test_linha_incompativel_com_persistencia_da_gestao_e_rejeitada(overrides: dict) -> None:
    with pytest.raises(ValidationError):
        AuditLogRecord.model_validate(row(**overrides))


def test_enum_mantem_valores_do_contrato_e_mock_financeiro() -> None:
    frontend = SERVICE.parent / 'frontend/src'
    for relative in ('api/services/financeiro/contrato.ts', 'mocks/semente.ts'):
        path = frontend / relative
        if not path.exists():
            pytest.skip('frontend fora deste checkout')
        source = path.read_text(encoding='utf-8')
        declaration = re.search(r'export type (?:AuditActionDto|AcaoDeAuditoria) = ([^\n]+)', source)
        assert declaration is not None
        assert re.findall(r"'([^']+)'", declaration[1]) == [action.value for action in AuditAction]
    assert (AuditAction.CREATE.value, AuditAction.DELETE.value, AuditAction.UPDATE.value) == (
        'criado', 'excluido', 'editado',
    )


def test_politicas_instaladas_no_sql_coincidem_com_metadados_das_models() -> None:
    source = MIGRATION.read_text(encoding='utf-8')
    bindings = re.findall(
        r"EXECUTE FUNCTION management_audit_capture_v3\('gestao', '([^']+)', '([^']+)', '([^']+)'\)",
        source,
    )
    assert len(bindings) == len(AUDIT_POLICIES) == 10
    assert {table for table, _, _ in bindings} == set(AUDIT_POLICIES)
    for table, keys, fields in bindings:
        policy = AUDIT_POLICIES[table]
        assert tuple(keys.split(',')) == policy.key_columns
        assert tuple(fields.split(',')) == policy.tracked_columns
        assert set(policy.key_columns) <= set(policy.tracked_columns)
        assert len(policy.tracked_columns) == len(set(policy.tracked_columns))
        assert not {'created_at', 'updated_at', 'total_participantes'} & set(policy.tracked_columns)
    # A seleção acontece na captura: ocultar campos apenas na resposta não basta.
    assert source.index('FROM jsonb_each(v_before)') < source.index("IF TG_OP = 'UPDATE' AND v_before = v_after")
    assert source.index('FROM jsonb_each(v_after)') < source.index('INSERT INTO audit_log')


def test_openapi_publica_enum_de_acoes() -> None:
    from management_service.main import app

    schemas = app.openapi()['components']['schemas']
    assert schemas['AuditAction']['enum'] == [action.value for action in AuditAction]
    assert schemas['AuditEntry']['properties']['action']['$ref'].endswith('/AuditAction')
