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
- **Autenticação**: o Bearer token é validado no auth-service (`GET /api/v1/me`), seguindo o
  financeiro. Toda rota, exceto `/health` (sem Bearer após #271), exige usuário `active` com perfil `management`
  ou `admin`; `GET /projetos/` aceita também `finance` (usada pelo financeiro após #264). Token ausente, malformado (esquema diferente de `Bearer`, vazio ou com espaço interno; espaços nas pontas são removidos e o esquema não diferencia maiúsculas, ao contrário do financeiro e do auth, que exigem `Bearer ` exato) ou recusado pelo auth retorna 401 com `WWW-Authenticate: Bearer`, usuário inativo ou
  sem perfil retorna 403 e resposta do auth com status diferente de 200 ou 401 retorna 503 (auth fora
  do ar, tempo esgotado ou corpo inválido em `/me` ainda retornam 500 até #285). Nenhuma rota da API
  é pública além de `/health` (o `/docs`, o `/redoc` e o `/openapi.json` do FastAPI também respondem
  sem token); `GET /projetos/` não fica aberta: após #264 o financeiro repassa o Bearer do usuário.
  O usuário validado é registrado como autor na auditoria, na mesma transação da alteração.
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
| `AUTH_API_URL` | http://auth-service:8082 | auth-service que valida o token em toda rota, sem `/api/v1` |
| `AUTH_TIMEOUT_SECONDS` | 3.0 | Tempo limite, em segundos, de cada etapa da validação do token (conexão: no máximo 1 s) |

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

A migração `20261122000000_management_audit_details` deve ser aplicada antes de usar esta versão.
Ela instala `management_audit_capture_v2` somente nos dez triggers da gestão. A estrutura de
`audit_log` e a função compartilhada `audit_log_capture_v1` permanecem intactas. O rollback dessa
migração restaura os triggers anteriores da gestão e preserva o histórico.

Os novos eventos guardam descrições com nomes/títulos e, nos vínculos, nomes das entidades envolvidas.
Essas descrições ficam no histórico mesmo depois de renomear ou excluir os cadastros. A ação, o motivo
e a descrição informados pela aplicação pertencem ao par **tipo + identificador** da entidade alvo;
exclusões de vínculos e alterações de FK decorrentes da mesma transação mantêm sua própria ação CRUD.
Alterações e eventos de auditoria são confirmados ou revertidos juntos.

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
O auth-service deve estar disponível para autorizar toda rota exceto `/health` (após #271),
leituras inclusive; se ele estiver fora do ar, a gestão ainda responde 500 em vez de 503 (#285).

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

Os testes `test_audit_integration.py` usam um PostgreSQL dedicado informado por
`MANAGEMENT_TEST_DATABASE_URL`. Cada teste cria um schema isolado, aplica as migrações e remove
somente esse schema no encerramento. Sem essa variável, os testes de integração são pulados.
Eles verificam os triggers reais, rollback, descrições, motivos, vínculos sem mudanças,
isolamento de autores, filtros da consulta e reversão/reaplicação da migração.

```powershell
$env:MANAGEMENT_TEST_DATABASE_URL = 'postgresql://usuario:senha@localhost:5432/banco_de_testes'
python -m pytest tests/test_audit_integration.py
```

## Endpoints

Base: `http://localhost:8081` | Swagger: `http://localhost:8081/docs` | Contrato: [../../docs/api/gestao-rotas.md](../../docs/api/gestao-rotas.md)

| Grupo | Rotas |
| --- | --- |
| Health | `GET /health` |
| Auditoria | `GET /audit-log/search` (usuário ativo `management` ou `admin`) |
| Projetos | `GET/POST /projetos/`, `GET/PUT/DELETE /projetos/{id}` |
| Financiadores | `GET/POST /financiadores/`, `GET/PUT/DELETE /financiadores/{cnpj}` |
| Atividades | `GET/POST /atividades/`, `GET/PUT/DELETE /atividades/{id}` |
| Funcionários | `GET/POST /funcionarios/`, `GET/PUT/DELETE /funcionarios/{cpf}` |
| Educandos | `GET/POST /educandos/`, `GET/PUT/DELETE /educandos/{cpf}` |
| Auxiliares | `/responsaveis`, `/responsabilidades`, `/participacoes-projeto`, `/participacoes-atividade` |

`GET /projetos/` também é usada pelo financial-service (lê `id` e `nome`, perfil `finance`): continua sendo uma lista simples.

### Motivo obrigatório nas exclusões

Todas as nove rotas `DELETE`, inclusive desvinculações, exigem um único parâmetro de query `reason`
com texto não vazio depois de remover espaços nas extremidades, como no financeiro:

```http
DELETE /educandos/01234567890?reason=Cadastro%20duplicado
Authorization: Bearer <accessToken>
```

Motivo ausente, vazio ou repetido retorna 400 antes de qualquer escrita; autenticação inválida
continua retornando 401/403/503. O motivo é registrado no evento de exclusão da entidade alvo,
sem ser atribuído a outras entidades removidas/alteradas por consequência. Não há restauração:
as exclusões seguem físicas e preservam as imagens anteriores no log.

Ao editar um cadastro, projetos e responsáveis são atualizados por diferença. Vínculos idênticos
não são apagados/recriados; só entram no histórico os vínculos removidos, criados ou efetivamente
alterados. Essas remoções fazem parte do PUT do cadastro, sem exigir um motivo de DELETE separado.
Alterações de presença e de status continuam como `editado`, com valores antes/depois.

As telas da gestão enviam `reason` ao excluir ou desvincular (`remover-*.ts` em
`services/frontend/src/api/services/gestao`). O contrato está em
[`docs/api/gestao-rotas.md` §12](../../docs/api/gestao-rotas.md#12-audit-log-audit-log).

### Consulta de auditoria da gestão

`GET /audit-log/search` consulta a tabela compartilhada `audit_log` somente com `domain = 'gestao'`.
A rota valida `Authorization: Bearer <accessToken>` antes de consultar o banco. Um usuário com apenas
o perfil `finance` recebe 403. Pelo proxy já existente, o endereço é `/api/gestao/audit-log/search`.

| Parâmetro | Comportamento |
| --- | --- |
| `action` | Ações separadas por vírgula: `criado`, `editado`, `cancelado`, `reativado`, `excluido`, `restaurado`, `pago` |
| `from`, `to` | Datas `YYYY-MM-DD`, inclusivas no fuso `America/Sao_Paulo`; datas inválidas ou intervalo invertido retornam 400 |
| `search` | Busca literal na descrição, tipo, rótulo, identificador e autor, sem distinguir maiúsculas ou acentos |
| `entityType` | Tipo exato: `pessoa`, `funcionario`, `educando`, `responsavel`, `financiador`, `projeto`, `atividade`, `participacao_pessoa_projeto`, `participacao_pessoa_atividade` ou `responsabilidade` |
| `entityId` | Identificador textual exato, preservando zeros e chaves compostas, como `01234567890:3` |
| `domain` | Opcional; somente `gestao` é aceito, inclusive quando o parâmetro é repetido |

A resposta segue a organização da auditoria financeira (`entries`, `count`, `totals`). Os eventos
vêm do mais recente para o mais antigo, com desempate pela sequência do log. `totals` aplica período
e busca textual e filtros de entidade, mas ignora o filtro de ação. Na gestão, a referência fica em `entity`, preservando
CPF, CNPJ e chaves compostas como texto; não há campo `transaction`.
`entity.label` e `changes[].label` apresentam os tipos e campos em português, mantendo os códigos
originais em `type` e `field` e os valores originais em `from`/`to`.

```json
{
  "entries": [{
    "id": 14,
    "at": "2026-11-22T10:30:00-03:00",
    "user": {"id": 7, "name": "gestao", "email": "gestao@mdca.org"},
    "action": "editado",
    "entity": {
      "domain": "gestao", "type": "pessoa", "label": "Pessoa", "id": "01234567890",
      "description": "Ana Souza", "deleted": false
    },
    "reason": null,
    "changes": [{"field": "nome", "label": "Nome", "from": "Ana", "to": "Ana Souza"}]
  }],
  "count": 1,
  "totals": {"criado": 0, "editado": 1, "cancelado": 0, "reativado": 0, "excluido": 0, "restaurado": 0, "pago": 0}
}
```

`changes` compara os dados antes/depois e ignora `created_at` e `updated_at`. Uma edição sem diferença
visível não aparece. `entity.deleted` considera o último evento da entidade, mesmo fora do período
pesquisado. Registros históricos sem autor continuam com `user.id = null`. Quando um registro antigo
não possui descrição, a consulta usa o nome/título dos snapshots ou o tipo e identificador como
alternativa. A consulta não altera registros nem cria novos eventos de auditoria.

Esta autorização protege a rota do management. A rota de auditoria existente no financial-service
mantém suas próprias permissões.

### Models, ações e seleção de campos

`models/auditoria.py` representa uma linha de `audit_log` com `AuditLogRecord`,
sem ORM: UUID interno, sequência pública, domínio, entidade, ação, autor, motivo,
descrição, snapshots e instante. A consulta converte essa model para os DTOs de
`schemas/auditoria.py`; não confunde o UUID persistido com o `id` numérico da API.
Snapshots JSONB são lidos preservando precisão decimal.

`AuditAction` é um enum usado na persistência, no contexto de escrita e na resposta
OpenAPI. `CREATE`, `UPDATE` e `DELETE` serializam como `criado`, `editado` e
`excluido`. Os demais valores do financeiro são mantidos para compatibilidade;
isso não cria operações de pagamento ou restauração na gestão.

`models/audit_policy.py` declara as chaves e as colunas auditáveis de cada uma das
dez tabelas. A política inclui os campos de negócio atuais, inclusive chaves e
vínculos, e exclui campos técnicos/calculados. O nome da tabela identifica a
entidade; não há um segundo enum com identificadores diferentes.

A migração `20261122000100_management_audit_field_policy` instala a função
`management_audit_capture_v3()` e a lista explícita de campos em cada gatilho.
O banco filtra os snapshots **antes** de comparar e gravar: mudanças apenas em
campos não selecionados não geram evento; campos não selecionados não entram nos
snapshots novos de criação, edição ou exclusão. Novas colunas não passam a ser
auditadas automaticamente. Uma alteração da política exige atualizar os metadados
Python e adicionar uma nova migração, sem editar as migrações já aplicadas.
O teste de correspondência entre model e SQL detecta listas divergentes.

Eventos históricos são preservados integralmente na leitura: não se aplica a
política nova retroativamente aos seus campos. O `down` desta nova migração
restaura os gatilhos v2 e preserva os logs, sem alterar gatilhos do financeiro.
Isso não substitui o backup nem a análise das migrações anteriores em bancos legados.

### Hook de persistência e critérios de aceite

O hook interno é `db.connection.get_cursor(commit=True)`, utilizado pelas escritas
dos serviços. Ele chama `core.audit.apply()` antes do SQL, compartilhando usuário,
ação, motivo e alvo com a transação. O gatilho faz a persistência; o cursor confirma
os dados e o histórico juntos ou desfaz ambos em caso de erro.

Assim, o requisito funcional de um hook que persiste automaticamente o histórico
é atendido por **hook transacional + trigger**, seguindo o financeiro. Não se
introduz uma chamada manual de INSERT de log em cada repository, nem uma gravação
após o commit que poderia perder eventos. Escritas SQL externas ainda são
capturadas pelo gatilho, mas não têm autor autenticado sem o contexto da aplicação.

### Contrato da listagem e mock de referência

A tela de auditoria da gestão (`services/frontend/src/pages/gestao/auditoria`) consome esta rota;
não há mock MSW específico da gestão. As referências usadas no desenho do contrato foram
`services/frontend/src/mocks/handlers/auditoria.ts`, `services/frontend/src/mocks/semente.ts` e o
contrato financeiro `services/frontend/src/api/services/financeiro/contrato.ts`.

| Contrato do mock financeiro | Contrato da gestão |
| --- | --- |
| `entries`, `count`, `totals` | Mesmos nomes e regra de contagem |
| `action`, `from`, `to`, `search` | Mesmos parâmetros; a gestão acrescenta filtros de entidade |
| `id`, `at`, `user`, `action`, `reason` | Mesma organização e valores de ação |
| `changes[].field/from/to` | Mesmos campos, acrescentando `label` em português |
| `transaction.id/description/deleted` | `entity.id/description/deleted`, acrescentando `domain/type/label` |
| Identificador numérico de lançamento | Identificador textual para CPF, CNPJ e chaves compostas |
| Totais independentes de `action` | Mesma regra, respeitando os outros filtros |

O exemplo revisável `tests/fixtures/auditoria_gestao.json` apresenta criação,
edição e exclusão para o frontend usar como referência. `test_audit_contract.py`
valida essa resposta usando a rota, serviço, models e serialização reais,
substituindo apenas a consulta SQL. `test_audit_models.py` também verifica que o
enum mantém os valores do contrato e do mock financeiros. Isso valida o contrato
do backend; não equivale a uma tela da gestão implementada ou a um teste visual.

Os testes PostgreSQL incluem seleção de campos na captura, updates técnicos sem
eventos, snapshots de criação/exclusão, validação de ações, rollback e retorno
v3 → v2 → v1 → v2 → v3 sem remover histórico nem alterar gatilhos alheios.
Eles continuam opcionais via `MANAGEMENT_TEST_DATABASE_URL` em banco exclusivo
de testes. Não aponte essa variável para o banco usado pelo sistema.

## Notas

- Erros sempre como `{ "error": "mensagem" }` (handlers em `main.py`).
- CORS liberado (`*`) para facilitar integração com frontend.
- Pool de conexões gerenciado globalmente e fechado no shutdown.
