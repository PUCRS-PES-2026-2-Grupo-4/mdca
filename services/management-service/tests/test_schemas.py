from datetime import datetime, timedelta, timezone

import pytest

from management_service.schemas import (
    AtividadeInput,
    AtividadeResponse,
    EducandoCreate,
    FuncionarioCreate,
    ProjetoInput,
    ResponsavelCreate,
)


class TestSchemas:
    def test_cpf_e_cnpj_aceitam_mascara_e_guardam_so_digitos(self) -> None:
        funcionario = FuncionarioCreate.model_validate(
            {"cpf": "123.456.789-00", "nome": "João", "cnpj": "12.345.678/0001-90"}
        )
        assert funcionario.cpf == "12345678900"
        assert funcionario.cnpj == "12345678000190"

    def test_cpf_com_tamanho_errado_e_recusado(self) -> None:
        with pytest.raises(ValueError):
            FuncionarioCreate.model_validate({"cpf": "123", "nome": "João"})

    def test_email_invalido_e_recusado(self) -> None:
        with pytest.raises(ValueError):
            FuncionarioCreate.model_validate({"cpf": "12345678900", "nome": "João", "email": "invalido"})

    def test_funcionario_tipo_invalido_e_recusado(self) -> None:
        with pytest.raises(ValueError):
            FuncionarioCreate.model_validate({"cpf": "12345678900", "nome": "João", "tipo": "estagiario"})

    def test_funcionario_aceita_camel_case_e_projetos_vazios_por_padrao(self) -> None:
        funcionario = FuncionarioCreate.model_validate(
            {"cpf": "12345678900", "nome": "João", "escolaridadeNivel": "Superior", "tipo": "voluntario"}
        )
        assert funcionario.escolaridade_nivel == "Superior"
        assert funcionario.projeto_ids == []

    def test_educando_exige_nascimento_e_usa_status_ativo_por_padrao(self) -> None:
        with pytest.raises(ValueError):
            EducandoCreate.model_validate({"cpf": "12345678900", "nome": "Maria"})

        educando = EducandoCreate.model_validate({"cpf": "12345678900", "nome": "Maria", "nascimento": "2013-01-01"})
        assert educando.status == "ativo"
        assert educando.responsaveis == []

    def test_educando_status_invalido_e_recusado(self) -> None:
        with pytest.raises(ValueError):
            EducandoCreate.model_validate(
                {"cpf": "12345678900", "nome": "Maria", "nascimento": "2013-01-01", "status": "formado"}
            )

    def test_responsavel_normaliza_cpf(self) -> None:
        responsavel = ResponsavelCreate.model_validate({"cpf": "987.654.321-00", "nome": "Maria"})
        assert responsavel.cpf == "98765432100"

    def test_projeto_recusa_fim_antes_do_inicio(self) -> None:
        with pytest.raises(ValueError, match="dataFim"):
            ProjetoInput.model_validate({"nome": "P", "dataInicio": "2026-12-01", "dataFim": "2026-01-01"})

    def test_projeto_sem_fim_e_valido(self) -> None:
        projeto = ProjetoInput.model_validate({"nome": "P", "dataInicio": "2026-12-01"})
        assert projeto.data_fim is None
        assert projeto.financiador_cnpj is None

    def test_atividade_sem_projeto_e_avulsa(self) -> None:
        atividade = AtividadeInput.model_validate({"titulo": "Oficina", "dataHora": "2026-10-05T14:00:00Z"})
        assert atividade.projeto_id is None

    def test_atividade_converte_horario_para_utc(self) -> None:
        atividade = AtividadeInput.model_validate({"titulo": "Oficina", "dataHora": "2026-10-05T11:00:00-03:00"})
        assert atividade.data_hora == datetime(2026, 10, 5, 14, 0)

    def test_atividade_sai_em_utc_com_z(self) -> None:
        resposta = AtividadeResponse.model_validate(
            {
                "id": 1,
                "titulo": "Oficina",
                "data_hora": datetime(2026, 10, 5, 14, 0),
                "total_participantes": 0,
                "total_presentes": 0,
            }
        )
        assert resposta.model_dump(mode="json", by_alias=True)["dataHora"] == "2026-10-05T14:00:00Z"

    def test_atividade_com_fuso_explicito_mantem_o_instante(self) -> None:
        fuso = timezone(timedelta(hours=-3))
        atividade = AtividadeInput.model_validate({"titulo": "O", "dataHora": datetime(2026, 1, 1, 21, 0, tzinfo=fuso)})
        assert atividade.data_hora == datetime(2026, 1, 2, 0, 0)
