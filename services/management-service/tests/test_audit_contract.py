"""Exemplo revisável do contrato da gestão, validado pela rota e serviço reais."""

import json
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from test_auditoria_service import GET_CURSOR, cursor, row

FIXTURE = Path(__file__).parent / 'fixtures/auditoria_gestao.json'


def _rows() -> list[dict]:
    return [
        row(seq=3, action='excluido', description='Ana Maria', deleted=True,
            before='{"nome":"Ana Maria"}', after=None, reason='Cadastro duplicado'),
        row(seq=2, description='Ana Maria', deleted=True,
            before='{"nome":"Ana"}', after='{"nome":"Ana Maria"}'),
        row(seq=1, action='criado', description='Ana', deleted=True,
            before=None, after='{"nome":"Ana"}'),
    ]


def test_listagem_real_corresponde_ao_exemplo_do_mock_de_gestao(client: TestClient) -> None:
    expected = json.loads(FIXTURE.read_text(encoding='utf-8'))
    # Somente o acesso SQL é substituído: rota, validação, models e serialização reais.
    with patch(GET_CURSOR) as get_cursor:
        cursor(get_cursor, _rows())
        result = client.get('/audit-log/search', params={'entityType': 'pessoa', 'entityId': '00123456789'})
    assert result.status_code == 200
    assert result.json() == expected


def test_filtro_de_acao_mantem_totais_do_mock_e_campos_exibidos(client: TestClient) -> None:
    expected = json.loads(FIXTURE.read_text(encoding='utf-8'))
    with patch(GET_CURSOR) as get_cursor:
        cursor(get_cursor, _rows())
        result = client.get('/audit-log/search', params={'action': 'editado', 'search': 'gestao'})
    expected['entries'] = [expected['entries'][1]]
    expected['count'] = 1
    assert result.status_code == 200
    assert result.json() == expected
