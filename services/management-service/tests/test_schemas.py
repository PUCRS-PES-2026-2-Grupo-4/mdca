import pytest

from management_service.schemas import (
    AtividadeCreate,
    EducandoCreate,
    FuncionarioCreate,
    PessoaCreate,
    PessoaUpdate,
    ProjetoCreate,
    ResponsavelCreate,
)


class TestSchemas:
    def test_pessoa_create_valid(self) -> None:
        data = {
            "cpf": "123.456.789-00",
            "nome": "João Silva",
        }
        pessoa = PessoaCreate.model_validate(data)
        assert pessoa.cpf == "123.456.789-00"
        assert pessoa.nome == "João Silva"

    def test_pessoa_create_invalid_cpf(self) -> None:
        with pytest.raises(ValueError):
            PessoaCreate.model_validate({"cpf": "123", "nome": "João"})

    def test_pessoa_create_invalid_email(self) -> None:
        with pytest.raises(ValueError):
            PessoaCreate.model_validate({"cpf": "123.456.789-00", "nome": "João", "email": "invalid-email"})

    def test_pessoa_update_partial(self) -> None:
        update = PessoaUpdate(nome="João Atualizado")
        assert update.nome == "João Atualizado"
        assert not hasattr(update, "cpf") or update.model_fields.get("cpf") is None

    def test_funcionario_create_valid(self) -> None:
        data = {
            "pessoa": {
                "cpf": "123.456.789-00",
                "nome": "João Silva",
            },
            "funcionario": {
                "cnpj": "12.345.678/0001-90",
                "ctps": "1234567/SP",
            }
        }
        funcionario = FuncionarioCreate.model_validate(data)
        assert funcionario.pessoa.cpf == "123.456.789-00"
        assert funcionario.funcionario.cnpj == "12.345.678/0001-90"

    def test_educando_create_valid(self) -> None:
        data = {
            "pessoa": {
                "cpf": "123.456.789-00",
                "nome": "João Silva",
            },
            "educando": {
                "situacao_socioeconomica": "Vulnerável",
                "num_pessoas_familia": 4,
                "renda_familiar": "1500.00",
            }
        }
        educando = EducandoCreate.model_validate(data)
        assert educando.pessoa.cpf == "123.456.789-00"
        assert educando.educando.situacao_socioeconomica == "Vulnerável"

    def test_responsavel_create_valid(self) -> None:
        data = {
            "cpf": "987.654.321-00",
            "nome": "Maria Silva",
            "profissao": "Professora",
        }
        responsavel = ResponsavelCreate.model_validate(data)
        assert responsavel.cpf == "987.654.321-00"
        assert responsavel.nome == "Maria Silva"

    def test_projeto_create_valid(self) -> None:
        data = {
            "id": 1,
            "nome": "Projeto Teste",
            "data_inicio": "2024-01-01",
            "data_fim": "2024-12-31",
            "tipo": "Educacional",
            "financiador_cnpj": "12.345.678/0001-90",
        }
        projeto = ProjetoCreate.model_validate(data)
        assert projeto.id == 1
        assert projeto.nome == "Projeto Teste"

    def test_atividade_create_valid(self) -> None:
        data = {
            "id": 1,
            "titulo": "Oficina de Matemática",
            "data_hora": "2024-03-15T14:00:00",
            "projeto_id": 1,
        }
        atividade = AtividadeCreate.model_validate(data)
        assert atividade.id == 1
        assert atividade.titulo == "Oficina de Matemática"
