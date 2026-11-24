from datetime import UTC, date, datetime
from typing import Any
from unittest.mock import MagicMock, patch

import pytest

from management_service.core.exceptions import ValidationError
from management_service.services.auditoria import ACTIONS, AuditoriaService

GET_CURSOR = "management_service.services.auditoria.get_cursor"


def row(**overrides: Any) -> dict[str, Any]:
    return {
        "id": "69e058b2-08cf-4b57-b43a-7c2941dc01e7",
        "domain": "gestao",
        "seq": 3,
        "created_at": datetime(2026, 8, 25, 17, 32, 10, 123, tzinfo=UTC),
        "entity_type": "pessoa",
        "entity_id": "00123456789",
        "action": "editado",
        "actor_id": 7,
        "actor_name": "Gestão",
        "actor_email": "gestao@mdca.org",
        "description": "João Silva",
        "reason": None,
        "before": '{"nome":"João","ativo":true,"updated_at":"a","observacoes":null}',
        "after": '{"nome":"João Silva","ativo":false,"updated_at":"b","observacoes":""}',
        "deleted": False,
        **overrides,
    }


def cursor(mock_get_cursor: MagicMock, rows: list[dict[str, Any]]) -> MagicMock:
    cur = mock_get_cursor.return_value.__enter__.return_value
    cur.fetchall.return_value = rows
    return cur


@patch(GET_CURSOR)
def test_consulta_so_gestao_em_ordem_e_preserva_identidade_textual(mock_get_cursor: MagicMock) -> None:
    cur = cursor(mock_get_cursor, [row()])
    result = AuditoriaService.buscar()
    mock_get_cursor.assert_called_once_with(commit=False)
    sql, params = cur.execute.call_args.args
    assert "WHERE a.domain = 'gestao'" in sql
    assert "l.domain = a.domain" in sql
    assert "l.entity_type = a.entity_type AND l.entity_id = a.entity_id" in sql
    assert "ORDER BY l.seq DESC LIMIT 1" in sql
    assert "l.after IS NULL AND l.action = 'excluido'" in sql
    assert sql.endswith("ORDER BY a.created_at DESC, a.seq DESC;")
    assert params is None
    entry = result.model_dump(mode="json", by_alias=True)["entries"][0]
    assert entry["id"] == 3
    assert entry["at"] == "2026-08-25T14:32:10-03:00"
    assert entry["user"] == {"id": 7, "name": "Gestão", "email": "gestao@mdca.org"}
    assert entry["entity"] == {
        "domain": "gestao", "type": "pessoa", "label": "Pessoa", "id": "00123456789",
        "description": "João Silva", "deleted": False,
    }
    assert entry["changes"] == [
        {"field": "ativo", "label": "Ativo", "from": "true", "to": "false"},
        {"field": "nome", "label": "Nome", "from": "João", "to": "João Silva"},
    ]
    assert "transaction" not in entry
    assert result.count == 1
    assert result.totals == {action: int(action == "editado") for action in ACTIONS}


@patch(GET_CURSOR)
def test_periodo_parametrizado_inclusivo_na_data_de_sao_paulo(mock_get_cursor: MagicMock) -> None:
    cur = cursor(mock_get_cursor, [])
    result = AuditoriaService.buscar(from_date="2026-08-01", to_date="2026-08-31", search="' OR 1=1 --")
    sql, params = cur.execute.call_args.args
    assert "(a.created_at AT TIME ZONE 'America/Sao_Paulo')::date >= %(from)s" in sql
    assert "(a.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= %(to)s" in sql
    assert params == {"from": date(2026, 8, 1), "to": date(2026, 8, 31)}
    assert "' OR 1=1 --" not in sql
    # Latest state considers the complete history, not just the searched period.
    assert "%(from)s" not in sql.split("FROM audit_log AS a")[0]
    assert result.entries == []
    assert result.count == 0
    assert result.totals == dict.fromkeys(ACTIONS, 0)


@patch(GET_CURSOR)
def test_filtro_acao_nao_limita_totais_e_busca_ignora_acentos(mock_get_cursor: MagicMock) -> None:
    cursor(mock_get_cursor, [
        row(),
        row(seq=2, action="excluido", after=None, deleted=True, reason="duplicado"),
        row(seq=1, description="Outra pessoa", actor_name="Outro", actor_email="outro@mdca.org"),
    ])
    result = AuditoriaService.buscar(action=" excluido, excluido, ", search=" JOAO ")
    assert result.count == 1
    assert result.entries[0].id == 2
    assert result.entries[0].entity.deleted is True
    assert result.entries[0].reason == "duplicado"
    assert result.totals["editado"] == 1
    assert result.totals["excluido"] == 1
    assert all(change.to is None for change in result.entries[0].changes)


@pytest.mark.parametrize("search", ["GESTAO", "GESTAO@MDCA.ORG"])
@patch(GET_CURSOR)
def test_busca_por_nome_ou_email_do_autor(mock_get_cursor: MagicMock, search: str) -> None:
    cursor(mock_get_cursor, [row()])
    assert AuditoriaService.buscar(search=search).count == 1


@patch(GET_CURSOR)
def test_criacao_vinculo_chave_composta_e_autor_ausente(mock_get_cursor: MagicMock) -> None:
    cursor(mock_get_cursor, [row(
        action="criado", entity_type="participacao_pessoa_atividade", entity_id="00123456789:9",
        actor_id=None, actor_name=None, actor_email=None, description=None, before=None,
        after='{"pessoa_cpf":"00123456789","atividade_id":9,"presenca":false,"created_at":"a"}',
    )])
    entry = AuditoriaService.buscar().entries[0]
    assert entry.entity.id == "00123456789:9"
    assert entry.entity.description == "Participação em atividade 00123456789:9"
    assert entry.entity.label == "Participação em atividade"
    assert entry.user.model_dump() == {"id": None, "name": "", "email": ""}
    assert [change.field for change in entry.changes] == ["atividade_id", "pessoa_cpf", "presenca"]
    assert all(change.from_ is None for change in entry.changes)
    assert [change.to for change in entry.changes] == ["9", "00123456789", "false"]
    assert [change.label for change in entry.changes] == ["Atividade", "CPF da pessoa", "Presença"]


@patch(GET_CURSOR)
def test_edicao_sem_mudanca_visivel_nao_entra_nos_totais(mock_get_cursor: MagicMock) -> None:
    cursor(mock_get_cursor, [row(before='{"nome":"Ana","updated_at":"a","notas":null}',
                                 after='{"nome":"Ana","updated_at":"b","notas":""}')])
    result = AuditoriaService.buscar()
    assert result.entries == []
    assert result.count == 0
    assert result.totals["editado"] == 0


@patch(GET_CURSOR)
def test_diferencas_preservam_precisao_decimal(mock_get_cursor: MagicMock) -> None:
    cursor(mock_get_cursor, [row(
        before='{"renda_familiar":1234567890123456.78}',
        after='{"renda_familiar":1234567890123456.79}',
    )])
    change = AuditoriaService.buscar().entries[0].changes[0]
    assert change.from_ == "1234567890123456.78"
    assert change.to == "1234567890123456.79"


@pytest.mark.parametrize("filters", [
    {"action": "apagado"},
    {"action": "criado,APAGADO"},
    {"from_date": "25/08/2026"},
    {"from_date": "2026-8-01"},
    {"to_date": "2026-02-30"},
    {"to_date": "2026-13-01"},
    {"from_date": "2026-08-31", "to_date": "2026-08-01"},
    {"from_date": "2026-08-01' OR true --"},
    {"entity_type": "transaction"},
    {"entity_type": "financeiro"},
    {"entity_type": "Pessoa"},
    {"entity_type": "pessoa' OR true --"},
])
def test_filtros_invalidos_nao_consultam_banco(filters: dict[str, str]) -> None:
    with patch(GET_CURSOR) as get_cursor, pytest.raises(ValidationError):
        AuditoriaService.buscar(**filters)
    get_cursor.assert_not_called()


@patch(GET_CURSOR)
def test_filtros_entidade_parametrizados_preservam_identificador_exato(mock_get_cursor: MagicMock) -> None:
    identifier = "00123456789:9' OR true --"
    cur = cursor(mock_get_cursor, [])
    AuditoriaService.buscar(entity_type="participacao_pessoa_atividade", entity_id=identifier)
    sql, params = cur.execute.call_args.args
    assert "WHERE a.domain = 'gestao'" in sql
    assert "AND a.entity_type = %(entity_type)s" in sql
    assert "AND a.entity_id = %(entity_id)s" in sql
    assert params == {"entity_type": "participacao_pessoa_atividade", "entity_id": identifier}
    assert identifier not in sql
    assert "%(entity_type)s" not in sql.split("FROM audit_log AS a")[0]
    assert "%(entity_id)s" not in sql.split("FROM audit_log AS a")[0]


@patch(GET_CURSOR)
def test_totais_respeitam_entidade_e_continuam_ignorando_acao(mock_get_cursor: MagicMock) -> None:
    cur = cursor(mock_get_cursor, [
        row(action="criado", before=None),
        row(action="editado"),
        row(action="excluido", after=None),
    ])
    result = AuditoriaService.buscar(entity_type="pessoa", entity_id="00123456789", action="editado")
    sql, params = cur.execute.call_args.args
    assert "AND a.entity_type = %(entity_type)s" in sql
    assert "AND a.entity_id = %(entity_id)s" in sql
    assert params == {"entity_type": "pessoa", "entity_id": "00123456789"}
    assert result.count == 1
    assert result.totals["criado"] == result.totals["editado"] == result.totals["excluido"] == 1


@pytest.mark.parametrize(("entity_type", "label"), [
    ("pessoa", "Pessoa"),
    ("funcionario", "Funcionário"),
    ("educando", "Educando"),
    ("responsavel", "Responsável"),
    ("financiador", "Financiador"),
    ("projeto", "Projeto"),
    ("atividade", "Atividade"),
    ("participacao_pessoa_projeto", "Participação em projeto"),
    ("participacao_pessoa_atividade", "Participação em atividade"),
    ("responsabilidade", "Vínculo com responsável"),
])
@patch(GET_CURSOR)
def test_tipos_de_gestao_tem_filtro_e_rotulo(
    mock_get_cursor: MagicMock, entity_type: str, label: str,
) -> None:
    cur = cursor(mock_get_cursor, [row(entity_type=entity_type)])
    entry = AuditoriaService.buscar(entity_type=entity_type).entries[0]
    assert cur.execute.call_args.args[1] == {"entity_type": entity_type}
    assert entry.entity.type == entity_type
    assert entry.entity.label == label


@pytest.mark.parametrize(("before", "after", "expected"), [
    ('{"nome":"Nome antigo"}', '{"nome":"Nome atual"}', "Nome atual"),
    ('{"titulo":"Oficina excluída"}', None, "Oficina excluída"),
    (None, '{"titulo":"Oficina criada"}', "Oficina criada"),
    (None, '{"id":9}', "Atividade 9"),
])
@patch(GET_CURSOR)
def test_descricao_legada_usa_snapshot_ou_tipo_e_id(
    mock_get_cursor: MagicMock, before: str | None, after: str | None, expected: str,
) -> None:
    cursor(mock_get_cursor, [row(
        entity_type="atividade", entity_id="9", description=None,
        action="excluido" if after is None else "criado", before=before, after=after,
    )])
    assert AuditoriaService.buscar().entries[0].entity.description == expected


@patch(GET_CURSOR)
def test_descricao_gravada_tem_precedencia_sobre_snapshot(mock_get_cursor: MagicMock) -> None:
    cursor(mock_get_cursor, [row(description="Descrição do evento", after='{"nome":"Nome novo"}')])
    assert AuditoriaService.buscar().entries[0].entity.description == "Descrição do evento"


@pytest.mark.parametrize("search", ["00123456789:9", "participacao_pessoa_atividade", "PARTICIPACAO EM ATIVIDADE"])
@patch(GET_CURSOR)
def test_busca_tambem_por_identificador_tipo_e_rotulo(mock_get_cursor: MagicMock, search: str) -> None:
    cursor(mock_get_cursor, [row(entity_type="participacao_pessoa_atividade", entity_id="00123456789:9")])
    assert AuditoriaService.buscar(search=search).count == 1


@patch(GET_CURSOR)
def test_rotulos_de_campos_nao_mudam_valores_originais(mock_get_cursor: MagicMock) -> None:
    cursor(mock_get_cursor, [row(
        entity_type="funcionario", before='{"tipo":"clt"}', after='{"tipo":"pj","campo_futuro":"valor"}',
    )])
    changes = AuditoriaService.buscar().model_dump(by_alias=True)["entries"][0]["changes"]
    assert changes == [
        {"field": "campo_futuro", "label": "Campo futuro", "from": None, "to": "valor"},
        {"field": "tipo", "label": "Tipo de vínculo", "from": "clt", "to": "pj"},
    ]
