from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from management_service.core import audit

DELETIONS = [
    (
        "/educandos/001.234.567-89", "educandos.EducandoService.deletar_educando",
        "educando", "00123456789", ("00123456789",),
    ),
    (
        "/funcionarios/001.234.567-89", "funcionarios.FuncionarioService.deletar_funcionario",
        "funcionario", "00123456789", ("00123456789",),
    ),
    (
        "/responsaveis/009.876.543-21", "educandos.ResponsavelService.deletar_responsavel",
        "responsavel", "00987654321", ("00987654321",),
    ),
    (
        "/financiadores/00123456000190", "projetos.FinanciadorService.deletar_financiador",
        "financiador", "00123456000190", ("00123456000190",),
    ),
    (
        "/projetos/003", "projetos.ProjetoService.deletar_projeto",
        "projeto", "3", (3,),
    ),
    (
        "/atividades/004", "atividades.AtividadeService.deletar_atividade",
        "atividade", "4", (4,),
    ),
    (
        "/responsabilidades/001.234.567-89/009.876.543-21",
        "educandos.ResponsabilidadeService.desvincular_responsavel",
        "responsabilidade", "00123456789:00987654321", ("00123456789", "00987654321"),
    ),
    (
        "/participacoes-projeto/001.234.567-89/003",
        "projetos.ParticipacaoPessoaProjetoService.desvincular_pessoa_projeto",
        "participacao_pessoa_projeto", "00123456789:3", ("00123456789", 3),
    ),
    (
        "/participacoes-atividade/001.234.567-89/004",
        "atividades.ParticipacaoPessoaAtividadeService.remover_participante_atividade",
        "participacao_pessoa_atividade", "00123456789:4", ("00123456789", 4),
    ),
]


@pytest.mark.parametrize(("path", "service", "entity_type", "entity_id", "args"), DELETIONS)
def test_toda_exclusao_exige_motivo_antes_de_executar_servico(
    client: TestClient, path: str, service: str, entity_type: str, entity_id: str, args: tuple,
) -> None:
    with patch(f"management_service.api.{service}") as delete:
        result = client.delete(path)
    assert result.status_code == 400
    assert "reason" in result.json()["error"]
    delete.assert_not_called()


@pytest.mark.parametrize(("path", "service", "entity_type", "entity_id", "args"), DELETIONS)
def test_motivo_trimado_fica_restrito_ao_alvo_da_exclusao(
    client: TestClient, path: str, service: str, entity_type: str, entity_id: str, args: tuple,
) -> None:
    contexts: list[audit.AuditContext] = []

    def remove(*_: object) -> None:
        contexts.append(audit.current())

    before = audit.current()
    with patch(f"management_service.api.{service}", side_effect=remove) as delete:
        result = client.delete(path, params={"reason": "  cadastro duplicado  "})
    assert result.status_code == 204
    delete.assert_called_once_with(*args)
    [context] = contexts
    assert context.actor == audit.Actor(1, "gestao", "gestao@mdca.org")
    assert context.action == "excluido"
    assert context.reason == "cadastro duplicado"
    assert context.entity_type == entity_type
    assert context.entity_id == entity_id
    assert audit.current() == before


@pytest.mark.parametrize("identifier", ["1.0", "01", "+1"])
@pytest.mark.parametrize(("path", "service", "entity_id", "args"), [
    ("/projetos/{id}", "projetos.ProjetoService.deletar_projeto", "1", (1,)),
    ("/atividades/{id}", "atividades.AtividadeService.deletar_atividade", "1", (1,)),
    ("/participacoes-projeto/00123456789/{id}",
     "projetos.ParticipacaoPessoaProjetoService.desvincular_pessoa_projeto", "00123456789:1", ("00123456789", 1)),
    ("/participacoes-atividade/00123456789/{id}",
     "atividades.ParticipacaoPessoaAtividadeService.remover_participante_atividade", "00123456789:1", ("00123456789", 1)),
])
def test_alvo_usa_mesma_conversao_de_id_que_endpoint(
    client: TestClient, identifier: str, path: str, service: str, entity_id: str, args: tuple,
) -> None:
    contexts = []
    with patch(f"management_service.api.{service}", side_effect=lambda *_: contexts.append(audit.current())) as delete:
        result = client.delete(path.format(id=identifier), params={"reason": "duplicado"})
    assert result.status_code == 204
    delete.assert_called_once_with(*args)
    assert contexts[0].entity_id == entity_id
    assert contexts[0].reason == "duplicado"


@pytest.mark.parametrize("params", [
    [("reason", "")],
    [("reason", " \t\n ")],
    [("reason", "primeiro"), ("reason", "segundo")],
    [("reason", "duplicado"), ("reason", "duplicado")],
])
def test_motivo_vazio_ou_ambiguo_nao_executa_exclusao(client: TestClient, params: list[tuple[str, str]]) -> None:
    with patch("management_service.api.projetos.FinanciadorService.deletar_financiador") as delete:
        result = client.delete("/financiadores/00123456000190", params=params)
    assert result.status_code == 400
    assert "reason" in result.json()["error"]
    delete.assert_not_called()


def test_motivo_no_corpo_nao_substitui_parametro_obrigatorio(client: TestClient) -> None:
    with patch("management_service.api.projetos.FinanciadorService.deletar_financiador") as delete:
        result = client.request("DELETE", "/financiadores/00123456000190", json={"reason": "duplicado"})
    assert result.status_code == 400
    delete.assert_not_called()


def test_swagger_documenta_motivo_obrigatorio_em_todas_exclusoes(client: TestClient) -> None:
    response = client.get("/openapi.json")
    assert response.status_code == 200
    operations = [methods["delete"] for methods in response.json()["paths"].values() if "delete" in methods]
    assert operations
    for operation in operations:
        reason = next(parameter for parameter in operation["parameters"] if parameter["name"] == "reason")
        assert reason["in"] == "query"
        assert reason["required"] is True
        assert reason["schema"]["minLength"] == 1
