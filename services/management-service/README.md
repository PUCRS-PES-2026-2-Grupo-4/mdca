# Management Service

Microserviço REST para gestão de pessoas (funcionários, educandos, responsáveis), projetos, financiadores, atividades e participações. Parte da plataforma MDCA.

## Tecnologias

- **Python 3.11+**
- **FastAPI** - API REST com validação automática (OpenAPI/Swagger)
- **PostgreSQL** - Banco relacional
- **psycopg3 + psycopg_pool** - Driver e pool de conexões
- **Pydantic v2** - Schemas de request/response
- **structlog** - Logging estruturado em JSON
- **pytest** - Testes

## Arquitetura

Camadas (orientadas a domínio):

| Camada | Responsabilidade | Local |
| --- | --- | --- |
| **API/Routers** | Definem rotas FastAPI, validam com schemas Pydantic e delegam aos services. | `src/management_service/api/` |
| **Schemas** | Modelos de entrada/saída (pessoa, funcionário, educando, responsável, projeto, financiador, atividade, participações). | `src/management_service/schemas/` |
| **Services** | Regras de negócio e acesso a dados via SQL cru com `get_cursor()`. Tratam exceções e logs. | `src/management_service/services/` |
| **DB** | Pool (`psycopg_pool`), helpers (`get_connection`/`get_cursor`), serialização JSON, migrations. | `src/management_service/db/` |
| **Core** | Configuração (`pydantic-settings`), exceções customizadas, logging. | `src/management_service/core/` |
| **Main** | App FastAPI, CORS, handlers de exceção, lifespan, health check, registro de routers. | `src/management_service/main.py` |

- **Herança de pessoa**: `pessoa` é a entidade base; `funcionario` e `educando` referenciam `pessoa(cpf)` com FK. `responsavel` é tabela própria.
- **Relacionamentos**: `responsabilidade` (educando↔responsável), `participacao_pessoa_projeto`, `participacao_pessoa_atividade`.
- **Educando**: `status` (`ativo`/`inativo`), `data_ingresso` e `observacoes`; condições de saúde ficaram consolidadas em `observacoes` (tabela de doenças removida).
- **Funcionário**: `tipo` (`clt`/`pj`/`voluntario`).
- **Transações**: `get_cursor()` gerencia commit/rollback automaticamente.
- **Exceções**: `ManagementServiceError` (400/404/409/422/500) mapeadas no `main.py` para `{ "error": "mensagem" }`, o formato do contrato; erros internos nunca expõem detalhes do banco.
- **JSON**: camelCase na entrada e na saída (`schemas/base.py`); CPF e CNPJ aceitos com ou sem máscara e guardados só com dígitos.
- **Migrations**: versionadas em `db/migrations/` com tabela `schema_migrations`, checksum, advisory lock e CLI (`up/down/status/--baseline`).
- **Seed**: dados de exemplo em `db/fixtures/mock_data.sql`, executados apenas em desenvolvimento/teste via `python -m management_service.db.seed`.

## Estrutura

```text
management-service/
├── Dockerfile
├── pyproject.toml
├── README.md
└── src/management_service/
    ├── api/           # Routers (funcionarios, educandos, projetos, atividades)
    ├── core/          # config, exceptions, logging
    ├── db/            # connection, migrate, seed, migrations/, fixtures/
    ├── main.py
    ├── schemas/       # Pydantic models
    └── services/      # Lógica + SQL
```

## Configuração

Copie `.env.example` para `.env`:

```bash
cp .env.example .env
```

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `POSTGRES_HOST` | localhost | Host do PostgreSQL |
| `POSTGRES_PORT` | 5432 | Porta do PostgreSQL |
| `POSTGRES_USER` | user | Usuário |
| `POSTGRES_PASSWORD` | password | Senha |
| `POSTGRES_DB` | mydb | Banco |
| `DATABASE_URL` | — | String completa (precedência sobre `POSTGRES_*`) |
| `APP_HOST` | 0.0.0.0 | Host da API |
| `APP_PORT` | 8081 | Porta da API |
| `LOG_LEVEL` | INFO | Nível de log |
| `APP_ENV` | development | Ambiente; o seed só roda em `development`/`test`/`local` sem `--force` |

## Migrações

Guia completo: [../../docs/api/migrations-management.md](../../docs/api/migrations-management.md). Migrações são imutáveis após aplicadas (verificação por checksum), rodam em transação com lock advisory e são rastreadas em `schema_migrations`.

```bash
# Aplicar pendentes
python -m management_service.db.migrate up

# Status
python -m management_service.db.migrate status

# Reverter último (apenas desenvolvimento)
python -m management_service.db.migrate down --steps 1

# Baseline para banco existente
python -m management_service.db.migrate --baseline
```

## Dados de exemplo (seed)

O seed é separado das migrations e usa `src/management_service/db/fixtures/mock_data.sql`. Ele só executa quando `APP_ENV` é `development`, `dev`, `local` ou `test`; em outros ambientes exige `--force`.

```bash
# Docker Compose (perfil seed)
make seed-management
# equivalente a: docker compose --profile seed run --rm management-seed

# Local (após aplicar migrations)
python -m management_service.db.seed
python -m management_service.db.seed --force  # ambientes fora da lista acima
```

A fixture é transacional e cobre pessoas, funcionários, educandos, responsáveis, financiadores, projetos, atividades e participações. Datas de projetos/atividades são relativas a `CURRENT_DATE` para manter o cenário atual.

## Execução

### Docker Compose (raiz do projeto)
```bash
docker compose up --build -d db management-migrate management-service
# ou
make migrate-management && docker compose up -d management-service
```
`management-migrate` executa `up` e `management-service` aguarda com `service_completed_successfully`.

### Local
```bash
python -m venv venv
venv\Scripts\activate  # Windows
pip install -e ".[dev]"
python -m management_service.db.migrate up
uvicorn management_service.main:app --host 0.0.0.0 --port 8081 --reload
```

### Testes
```bash
pytest
pytest --cov=management_service --cov-report=html
```

## Endpoints

Base: `http://localhost:8081` | Swagger: `http://localhost:8081/docs` | Contrato: [../../docs/api/gestao-rotas.md](../../docs/api/gestao-rotas.md)

| Grupo | Rotas |
| --- | --- |
| Health | `GET /health` |
| Projetos | `GET/POST /projetos/`, `GET/PUT/DELETE /projetos/{id}` |
| Financiadores | `GET/POST /financiadores/`, `GET/PUT/DELETE /financiadores/{cnpj}` |
| Atividades | `GET/POST /atividades/`, `GET/PUT/DELETE /atividades/{id}` |
| Funcionários | `GET/POST /funcionarios/`, `GET/PUT/DELETE /funcionarios/{cpf}` |
| Educandos | `GET/POST /educandos/`, `GET/PUT/DELETE /educandos/{cpf}` |
| Auxiliares | `/responsaveis`, `/responsabilidades`, `/participacoes-projeto`, `/participacoes-atividade` |

`GET /projetos/` também é usada pelo financial-service (lê `id` e `nome`): continua sendo uma lista simples.

## Notas

- Erros sempre como `{ "error": "mensagem" }` (handlers em `main.py`).
- CORS liberado (`*`) para facilitar integração com frontend.
- Pool de conexões gerenciado globalmente e fechado no shutdown.
