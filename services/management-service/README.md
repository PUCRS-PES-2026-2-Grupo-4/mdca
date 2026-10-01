# Management Service

Microserviço para gerenciamento de educandos, funcionários, projetos, atividades e responsáveis.

## Tecnologias

- **Python 3.11+**
- **FastAPI** - Framework web moderno e rápido
- **PostgreSQL** - Banco de dados relacional
- **psycopg3** - Driver PostgreSQL assíncrono com pool de conexões
- **Pydantic v2** - Validação de dados e serialização
- **structlog** - Logging estruturado em JSON
- **pytest** - Testes unitários e de integração

## Estrutura do Projeto

```
management-service/
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile
├── pyproject.toml
├── README.md
├── src/
│   └── management_service/
│       ├── __init__.py
│       ├── main.py                 # Entry point da aplicação
│       ├── api/                    # Rotas da API (FastAPI routers)
│       │   ├── __init__.py
│       │   ├── atividades.py       # Atividades + Participações
│       │   ├── educandos.py        # Educandos + Responsáveis + Doenças + Responsabilidades
│       │   ├── funcionarios.py     # Funcionários
│       │   └── projetos.py         # Projetos + Financiadores + Participações
│       ├── core/                   # Configurações e utilitários centrais
│       │   ├── __init__.py
│       │   ├── config.py           # Configurações via Pydantic Settings
│       │   ├── exceptions.py       # Exceções customizadas
│       │   └── logging.py          # Configuração de logging estruturado
│       ├── db/                     # Camada de acesso a dados
│       │   ├── __init__.py
│       │   ├── connection.py       # Pool de conexões e utilitários
│       │   ├── create_tables.sql   # Schema (idempotente)
│       │   └── migrate.py          # Aplica o schema: python -m management_service.db.migrate
│       ├── schemas/                # Modelos Pydantic (request/response)
│       │   ├── __init__.py
│       │   ├── atividade.py
│       │   ├── educando.py
│       │   ├── pessoa.py
│       │   └── projeto.py
│       └── services/               # Lógica de negócio
│           ├── __init__.py
│           ├── atividade.py
│           ├── educando.py
│           ├── funcionario.py
│           └── projeto.py
└── tests/                          # Testes automatizados
    ├── conftest.py
    ├── test_atividades_api.py
    ├── test_config.py
    ├── test_educandos_api.py
    ├── test_exceptions.py
    ├── test_funcionario_service.py
    ├── test_funcionarios_api.py
    ├── test_health.py
    ├── test_relacoes_api.py
    ├── test_relacoes_service.py
    └── test_schemas.py
```

## Configuração

### Variáveis de Ambiente

Copie `.env.example` para `.env` e ajuste conforme necessário:

```bash
cp .env.example .env
```

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `POSTGRES_HOST` | localhost | Host do PostgreSQL |
| `POSTGRES_PORT` | 5432 | Porta do PostgreSQL |
| `POSTGRES_USER` | user | Usuário do banco |
| `POSTGRES_PASSWORD` | password | Senha do banco |
| `POSTGRES_DB` | mydb | Nome do banco de dados |
| `DATABASE_URL` | — | String de conexão completa; se definida, tem precedência sobre `POSTGRES_*` |
| `APP_HOST` | 0.0.0.0 | Host da aplicação |
| `APP_PORT` | 8081 | Porta da aplicação |
| `LOG_LEVEL` | INFO | Nível de log (DEBUG, INFO, WARNING, ERROR) |

## Execução

### Com Docker Compose (Recomendado - a partir da raiz do projeto)

A partir do diretório raiz do projeto (`mdca/`):

```bash
# Subir todos os serviços (Postgres + Management Service + Financial Service)
docker compose up --build -d

# Apenas o Management Service e dependências
docker compose up --build -d db management-migrate management-service

# Ver logs
docker compose logs -f management-service

# Reaplicar migração manualmente
docker compose run --rm management-migrate

# Parar tudo (use -v para apagar os dados do Postgres)
docker compose down
```

- API: `http://localhost:8081` · Swagger: `http://localhost:8081/docs`
- Postgres exposto em `localhost:5432` (usuário/senha/banco: conforme `.env` da raiz)

> **Nota:** O `docker-compose.yml` na raiz do projeto já define os serviços `management-service` e `management-migrate`. O serviço `management-migrate` roda automaticamente antes do `management-service` aplicar as migrações do banco.

### Com Docker (standalone - a partir deste diretório)

```bash
# Build da imagem
docker build -t management-service .

# Executar container (requer Postgres rodando e DATABASE_URL configurada)
docker run -d \
  --name management-service \
  -p 8081:8081 \
  --env-file .env \
  management-service
```

### Desenvolvimento Local

```bash
# Criar ambiente virtual
python -m venv venv
source venv/bin/activate  # Linux/Mac
# ou
venv\Scripts\activate  # Windows

# Instalar o pacote e as dependências de desenvolvimento
pip install -e ".[dev]"

# Criar as tabelas (idempotente) - requer Postgres rodando
python -m management_service.db.migrate

# Iniciar servidor
uvicorn management_service.main:app --host 0.0.0.0 --port 8081 --reload
```

### Testes

```bash
# Executar todos os testes
pytest

# Com cobertura
pytest --cov=management_service --cov-report=html

# Apenas testes unitários (exclui integração se houver)
pytest tests/ -k "not integration"

# Testes específicos
pytest tests/test_funcionarios_api.py -v
pytest tests/test_educandos_api.py -v
pytest tests/test_atividades_api.py -v
```

## Endpoints da API

Base URL: `http://localhost:8081`

### Health Check
```
GET /health
```

### Funcionários
```
POST   /funcionarios/              # Criar funcionário
GET    /funcionarios/{cpf}         # Buscar por CPF
GET    /funcionarios/              # Listar todos
PATCH  /funcionarios/{cpf}         # Atualizar
DELETE /funcionarios/{cpf}         # Deletar
```

### Educandos
```
POST   /educandos/                 # Criar educando
GET    /educandos/{cpf}            # Buscar por CPF
GET    /educandos/                 # Listar todos
PATCH  /educandos/{cpf}            # Atualizar
DELETE /educandos/{cpf}            # Deletar
```

### Responsáveis
```
POST   /responsaveis/              # Criar responsável
GET    /responsaveis/{cpf}         # Buscar por CPF
GET    /responsaveis/              # Listar todos
PATCH  /responsaveis/{cpf}         # Atualizar
DELETE /responsaveis/{cpf}         # Deletar
```

### Responsabilidades (Vínculo Educando-Responsável)
```
POST   /responsabilidades/                          # Vincular responsável
GET    /responsabilidades/educando/{educando_cpf}  # Listar responsáveis do educando
DELETE /responsabilidades/{educando_cpf}/{responsavel_cpf}  # Desvincular
```

### Doenças Crônicas
```
POST   /doencas-cronicas/                          # Adicionar doença
GET    /doencas-cronicas/educando/{educando_cpf}  # Listar doenças do educando
PATCH  /doencas-cronicas/{doenca_id}               # Atualizar
DELETE /doencas-cronicas/{doenca_id}               # Deletar
```

### Financiadores
```
POST   /financiadores/           # Criar financiador
GET    /financiadores/{cnpj}     # Buscar por CNPJ
GET    /financiadores/           # Listar todos
PATCH  /financiadores/{cnpj}     # Atualizar
DELETE /financiadores/{cnpj}     # Deletar
```

### Projetos
```
POST   /projetos/                # Criar projeto
GET    /projetos/{projeto_id}    # Buscar por ID
GET    /projetos/                # Listar todos
PATCH  /projetos/{projeto_id}    # Atualizar
DELETE /projetos/{projeto_id}    # Deletar (cascata: remove atividades e participações)
```

### Participações em Projetos
```
POST   /participacoes-projeto/                    # Vincular pessoa a projeto
GET    /participacoes-projeto/projeto/{projeto_id}  # Listar pessoas do projeto
DELETE /participacoes-projeto/{pessoa_cpf}/{projeto_id}  # Desvincular
```

### Atividades
```
POST   /atividades/                    # Criar atividade
GET    /atividades/{atividade_id}      # Buscar por ID
GET    /atividades/projeto/{projeto_id}  # Listar atividades do projeto
PATCH  /atividades/{atividade_id}      # Atualizar
DELETE /atividades/{atividade_id}      # Deletar (cascata: remove presenças)
```

### Participações em Atividades (Presença)
```
POST   /participacoes-atividade/                          # Registrar participante
PATCH  /participacoes-atividade/{pessoa_cpf}/{atividade_id}  # Marcar presença
GET    /participacoes-atividade/atividade/{atividade_id}    # Listar participantes
DELETE /participacoes-atividade/{pessoa_cpf}/{atividade_id}  # Remover participante
```

## Exemplos de Requisição

### Criar Funcionário
```bash
curl -X POST http://localhost:8081/funcionarios/ \
  -H "Content-Type: application/json" \
  -d '{
    "pessoa": {
      "cpf": "123.456.789-00",
      "nome": "João Silva",
      "email": "joao@email.com",
      "celular": "11 91234-5678"
    },
    "funcionario": {
      "cnpj": "12.345.678/0001-90",
      "ctps": "1234567/SP"
    }
  }'
```

### Criar Educando
```bash
curl -X POST http://localhost:8081/educandos/ \
  -H "Content-Type: application/json" \
  -d '{
    "pessoa": {
      "cpf": "987.654.321-00",
      "nome": "Pedro Santos",
      "email": "pedro@email.com",
      "nascimento": "2010-05-15"
    },
    "educando": {
      "situacao_socioeconomica": "Vulnerável",
      "num_pessoas_familia": 4,
      "renda_familiar": "1500.00",
      "programa_transferencia": "Bolsa Família",
      "tipo_moradia": "Alugada",
      "motivo_ingresso": "Indicação social"
    }
  }'
```

### Criar Projeto
```bash
curl -X POST http://localhost:8081/projetos/ \
  -H "Content-Type: application/json" \
  -d '{
    "nome": "Projeto Educação Integral",
    "data_inicio": "2024-01-01",
    "data_fim": "2024-12-31",
    "tipo": "Educacional",
    "financiador_cnpj": "12.345.678/0001-90"
  }'
```

### Registrar Presença em Atividade
```bash
curl -X PATCH "http://localhost:8081/participacoes-atividade/123.456.789-00/1?presenca=true"
```

## Documentação Interativa

- **Swagger UI**: `http://localhost:8081/docs`
- **ReDoc**: `http://localhost:8081/redoc`

## Códigos de Erro

| Código HTTP | Código Interno | Descrição |
|-------------|----------------|-----------|
| 404 | NOT_FOUND | Recurso não encontrado |
| 409 | CONFLICT | Conflito (ex: CPF/CNPJ duplicado) |
| 422 | VALIDATION_ERROR | Erro de validação dos dados |
| 500 | DATABASE_ERROR | Erro interno do banco de dados |

Formato de resposta de erro:
```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Funcionário não encontrado: 123.456.789-00",
    "details": {
      "resource": "Funcionário",
      "identifier": "123.456.789-00"
    }
  }
}
```

## Modelo de Dados

### Entidades Principais

- **Pessoa** (abstrata) → Funcionário, Educando
- **Funcionário** - Dados profissionais (CNPJ, CTPS)
- **Educando** - Dados socioeconômicos, saúde, responsáveis
- **Responsável** - Responsável legal do educando
- **Financiador** - Entidade que financia projetos
- **Projeto** - Projeto vinculado a financiador
- **Atividade** - Atividade vinculada a projeto
- **Participação Pessoa-Projeto** - Alocação de pessoas em projetos
- **Participação Pessoa-Atividade** - Presença/frequência em atividades
- **Doença Crônica** - Condições de saúde do educando

## Licença

Projeto acadêmico - MDCA PUCRS