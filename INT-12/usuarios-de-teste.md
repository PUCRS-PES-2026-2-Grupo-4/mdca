# Usuários de teste da INT-12

Banco local, criado só para o E2E (`docker compose -p mdca-int12 up -d --build db auth-migrate auth-service`, com `ACCESS_TOKEN_EXPIRES=30`) e apagado no fim.

| E-mail | Papel | Como foi criado |
|---|---|---|
| `admin@example.com` | `admin` | pela migração do auth-service (senha padrão do `config.go`) |
| `ana.financeiro@mdca.test` | `finance` | `POST /api/v1/register` |
| `bruno.projetos@mdca.test` | `management` | `POST /api/v1/register` |

A senha dos dois usuários registrados foi gerada na hora e passada ao script por variável de ambiente (`E2E_PASSWORD`); não fica no repositório.

No mock (`npm run dev:mock`, cenário C11) os usuários são os da semente: `admin@mdca.org`, `financeiro@mdca.org` e `projetos@mdca.org`.
