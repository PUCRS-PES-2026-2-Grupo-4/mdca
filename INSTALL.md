# Instalação e deploy

Três formas de rodar o MDCA:

| Ambiente | Front | Back | Banco | Anexos |
|---|---|---|---|---|
| [Local](#1-ambiente-local) | `vite preview` (Docker) | Docker Compose | Postgres no Compose | RustFS no Compose |
| [Servidor único](#2-produção-em-servidor-único) | `vite preview` atrás do Caddy | Docker Compose | Postgres no Compose | RustFS no Compose |
| [Nuvem](#3-produção-em-nuvem-cloudflare--cloud-run--neon) | Cloudflare Pages + Pages Function | Google Cloud Run (imagens no Artifact Registry) | Neon, um banco por serviço | Cloudflare R2 (ou outro S3) |

| Serviço | Porta | Stack | Comando de migração |
|---|---|---|---|
| `auth-service` | 8082 | Go | `/app/auth-migrate up` (também cria o primeiro admin) |
| `management-service` | 8081 | Python | `python -m management_service.db.migrate up` |
| `financial-service` | 8080 | Go | `/app/financial-migrate up` |
| `frontend` | 3000 | React/Vite | — |

O front chama `/api/auth/*`, `/api/gestao/*` e `/api/financeiro/*`. Um proxy repassa cada prefixo ao serviço certo: o Vite no Compose, a Pages Function (`services/frontend/functions/api/[[path]].ts`) na nuvem.

---

## 1. Ambiente local

Requisitos: Docker com Compose v2, `make`, Git. Para desenvolver fora do Docker: Node 24, Go 1.26, Python 3.11 + `uv`.

```bash
git clone <url-do-repo> mdca && cd mdca
make up                      # build + sobe tudo; migrações rodam sozinhas
make seed-management         # opcional: dados de exemplo da gestão
```

| URL | Conteúdo |
|---|---|
| http://localhost:3000 | Aplicação |
| http://localhost:8082/health, :8081/health, :8080/health | Health dos serviços |
| http://localhost:9001 | Console do storage (`mdca-storage` / `mdca-storage-secret`) |

Login inicial: `admin@example.com` / `change-me-admin`.

| Tarefa | Comando |
|---|---|
| Logs | `make logs` |
| Parar | `make down` |
| Zerar o banco e migrar de novo | `make reset-database` |
| Front com hot reload (back no Compose) | `npm install` na raiz; `cd services/frontend && npm run dev` → http://localhost:5173 |
| Front sem back (mock) | `cd services/frontend && npm run dev:mock` |

O ambiente local não precisa de arquivo de variáveis: os padrões ficam em `docker-compose.yml`. Para trocar um valor, crie um `.env` na raiz com as variáveis de `prod/.env.example` que quiser mudar.

---

## 2. Produção em servidor único

`make up:prod` sobe o mesmo `docker-compose.yml` com `prod/docker-compose.prod.yml` por cima:

- As portas internas (banco, storage, APIs, front) ficam fechadas.
- Os segredos vêm de `prod/.env`. Sem um segredo obrigatório, a subida falha.
- O Caddy (`prod/Caddyfile`) atende as portas 80 e 443, com HTTPS automático (Let's Encrypt).

| Arquivo | Versionado | Conteúdo |
|---|---|---|
| `prod/docker-compose.prod.yml` | Sim | Override do Compose |
| `prod/Caddyfile` | Sim | Proxy reverso: `APP_DOMAIN` → front, `FILES_DOMAIN` → storage |
| `prod/.env.example` | Sim | Modelo de variáveis, sem segredos |
| `prod/.env` | **Não** (`.gitignore`) | Seus valores reais |

### 2.1 Requisitos

- Linux com Docker Engine e Compose **≥ 2.24.4** (necessário para `!reset`), `make` e Git. Mínimo sugerido: 2 vCPU, 4 GB RAM.
- Dois domínios apontando (registro A/AAAA) para o servidor: um para a aplicação (`app.exemplo.org`) e um para os anexos (`arquivos.exemplo.org`).
- Portas 80 e 443 abertas no firewall. Nenhuma outra porta precisa ficar aberta.

### 2.2 Instalar

```bash
git clone <url-do-repo> mdca && cd mdca
cp prod/.env.example prod/.env
nano prod/.env               # preencha domínios, senhas e segredos (openssl rand -hex 24)
make up:prod
```

Na primeira subida, o Caddy emite os certificados. Para isso, o DNS já precisa apontar para o servidor. Depois, abra `https://<APP_DOMAIN>` e entre com `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

### 2.3 Operar

```bash
PROD="docker compose --env-file prod/.env -f docker-compose.yml -f prod/docker-compose.prod.yml"
```

| Tarefa | Comando |
|---|---|
| Atualizar | `git pull && make up:prod` (as migrações rodam a cada subida) |
| Logs | `$PROD logs -f` |
| Parar | `$PROD down` |
| Backup do banco | `$PROD exec db pg_dump -U <POSTGRES_USER> <POSTGRES_DB> > backup.sql` |

- Faça backup também do volume `storage_data` (anexos).
- Não rode `make seed-management` em produção: `APP_ENV=production` bloqueia o seed.

Os links de anexo saem como `http://<FILES_DOMAIN>/...`, porque o storage interno não usa TLS. O Caddy redireciona para HTTPS, e a assinatura continua válida, porque ela cobre o host, não o esquema. Teste um upload e um download depois da primeira subida.

---

## 3. Produção em nuvem (Cloudflare + Cloud Run + Neon)

Fluxo automático depois da configuração:

```mermaid
flowchart LR
  REL[merge do PR de release] --> RP[CI/CD: release-please]
  RP -->|release do front| PAGES[deploy-frontend → Cloudflare Pages]
  RP -->|release de algum serviço do back| DEP[Deploy Backend]
  DEP -->|docker build + push| AR[(Artifact Registry)]
  DEP -->|docker run ... migrate up| NEON[(Neon)]
  DEP -->|gcloud run deploy| RUN[Cloud Run]
  AR --> RUN
```

| Workflow | Arquivo | Dispara quando | Faz |
|---|---|---|---|
| CI/CD | `.github/workflows/ci-cd.yml` | PR e push na `main` | build de teste; release-please; deploy do front quando há release do front; chama o Deploy Backend quando há release de algum serviço do back |
| Deploy Backend | `.github/workflows/deploy-backend.yml` | chamado pelo CI/CD, ou manual | para cada serviço: build, push no Artifact Registry, migração no Neon e deploy no Cloud Run (auth → management → financial) |

Um push comum na `main` não faz deploy: só o merge do PR de release faz. O Deploy Backend lê as versões em `.release-please-manifest.json` e pula o serviço que já roda aquela versão, então só os serviços com release nova são implantados. No disparo manual, `force: true` refaz tudo.

Faça as etapas na ordem. Guarde cada valor marcado com 🔑: ele vira um secret ou uma variable do GitHub na [etapa 3.6](#36-secrets-e-variables-do-github).

### 3.1 Contas necessárias

| Conta | Uso | Custo esperado |
|---|---|---|
| GitHub (acesso de admin ao repo) | CI/CD, secrets | — |
| Google Cloud, com faturamento ativo | Cloud Run e Artifact Registry | Camada gratuita cobre uso baixo |
| Neon | Postgres | Plano Free |
| Cloudflare | Pages e R2 | Plano Free |

### 3.2 Neon (bancos)

1. Crie um projeto. Região: a mais próxima do Cloud Run (ex.: AWS São Paulo para `southamerica-east1`).
2. Em **Databases**, crie `auth`, `management` e `financial`.
3. Em **Connect**, escolha cada banco, **desligue Connection pooling** e copie a string.
4. Remova `&channel_binding=require` da string dos serviços Go (auth e financial). O driver Go repassa esse parâmetro ao servidor, e a conexão falha. Mantenha `sslmode=require`.

| Secret 🔑 | Exemplo |
|---|---|
| `AUTH_DATABASE_URL` | `postgresql://neondb_owner:SENHA@ep-xxx.sa-east-1.aws.neon.tech/auth?sslmode=require` |
| `FINANCIAL_DATABASE_URL` | `postgresql://neondb_owner:SENHA@ep-xxx.sa-east-1.aws.neon.tech/financial?sslmode=require` |
| `MANAGEMENT_DATABASE_URL` | `postgresql://neondb_owner:SENHA@ep-xxx.sa-east-1.aws.neon.tech/management?sslmode=require&channel_binding=require` |

As tabelas são criadas pelo Deploy Backend. Não rode SQL manualmente.

### 3.3 Cloudflare R2 (anexos)

Opcional. Sem ele, o financeiro registra só os metadados dos anexos, sem o arquivo.

1. **R2 → Create bucket**: nome `attachments`.
2. **R2 → Manage API tokens → Create API token**: permissão **Object Read & Write**, restrita ao bucket `attachments`. Copie Access Key ID e Secret Access Key.
3. O **Account ID** aparece na página inicial do R2.

| Secret 🔑 | Valor |
|---|---|
| `S3_ENDPOINT` | `<ACCOUNT_ID>.r2.cloudflarestorage.com` (sem `https://`) |
| `S3_ACCESS_KEY` | Access Key ID |
| `S3_SECRET_KEY` | Secret Access Key |
| `S3_BUCKET` | `attachments` |
| `S3_REGION` | `auto` |

Outro provedor compatível com S3 também serve, por exemplo GCS com chaves HMAC (`storage.googleapis.com`).

### 3.4 Google Cloud (Cloud Run + Artifact Registry)

Com o [gcloud CLI](https://cloud.google.com/sdk/docs/install) instalado:

```bash
PROJECT=mdca-prod            # ID do projeto (único no GCP)
REGION=southamerica-east1
gcloud auth login
gcloud projects create $PROJECT          # ou use um projeto existente
gcloud config set project $PROJECT
# Ative o faturamento do projeto no console antes de continuar.
gcloud services enable run.googleapis.com artifactregistry.googleapis.com

# Repositório das imagens. O nome "mdca" é fixo em .github/scripts/deploy-cloud-run.sh.
gcloud artifacts repositories create mdca --repository-format=docker --location=$REGION

SA=github-deploy@$PROJECT.iam.gserviceaccount.com
gcloud iam service-accounts create github-deploy
for role in roles/run.admin roles/iam.serviceAccountUser roles/artifactregistry.writer; do
  gcloud projects add-iam-policy-binding $PROJECT --member=serviceAccount:$SA --role=$role
done
gcloud iam service-accounts keys create gcp-key.json --iam-account=$SA

gcloud projects describe $PROJECT --format='value(projectNumber)'   # anote: usado na etapa 3.5
```

| Secret/variable 🔑 | Valor |
|---|---|
| secret `GCP_CREDENTIALS` | Conteúdo de `gcp-key.json`. Apague o arquivo depois. |
| variable `GCP_PROJECT_ID` | `$PROJECT` |
| variable `GCP_REGION` | `$REGION` (vale para o Cloud Run e para o Artifact Registry) |

Os serviços sobem públicos (`--allow-unauthenticated`), porque a aplicação faz a própria autenticação com JWT. Se a organização do GCP bloquear `allUsers` ou a criação de chaves, peça ao admin da organização uma exceção para o projeto.

### 3.5 Cloudflare Pages (front)

1. Crie o projeto, com produção na `main`:
   ```bash
   npx wrangler login
   npx wrangler pages project create mdca --production-branch main
   ```
2. **Workers & Pages → mdca → Settings → Variables and Secrets** (ambiente *Production*). Use a URL determinística do Cloud Run, `https://<serviço>-<PROJECT_NUMBER>.<REGION>.run.app`:

   | Variável | Valor |
   |---|---|
   | `AUTH_API_URL` | `https://auth-service-<PROJECT_NUMBER>.southamerica-east1.run.app` |
   | `GESTAO_API_URL` | `https://management-service-<PROJECT_NUMBER>.southamerica-east1.run.app` |
   | `FINANCEIRO_API_URL` | `https://financial-service-<PROJECT_NUMBER>.southamerica-east1.run.app` |

   Depois do primeiro deploy do back, confira com `gcloud run services list --format='value(URL)'`. Uma mudança nessas variáveis só vale a partir do próximo deploy do Pages (**Deployments → Retry deployment**).
3. **My Profile → API Tokens → Create Token → Custom token**: permissão *Account → Cloudflare Pages → Edit*.

| Secret 🔑 | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN` | O token |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID (lateral direita do dashboard) |
| `CLOUDFLARE_PROJECT_NAME` | `mdca` |

O build do front não precisa de variável. `services/frontend/.env.production` já desliga o mock, e o padrão `VITE_API_URL=/api` aponta para a Pages Function.

### 3.6 Secrets e variables do GitHub

**Token do release-please (recomendado).** Um PR aberto com o `GITHUB_TOKEN` padrão não dispara workflows, então o PR de release fica sem checks. Para que a CI rode nesse PR:

1. **GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token.**
2. *Resource owner*: a organização dona do repo. *Repository access*: só este repo.
3. Permissões *Read and write* em **Contents**, **Pull requests** e **Issues**.
4. Salve o token como o secret `RELEASE_PLEASE_TOKEN`.

Se a organização não aceitar fine-grained tokens, um admin precisa liberar em *Settings → Personal access tokens*. Sem esse secret, o workflow usa o `GITHUB_TOKEN`, e o PR de release continua sem checks.

Cadastre tudo em **Settings → Secrets and variables → Actions**, ou pelo `gh`:

```bash
gh secret set AUTH_DATABASE_URL          # cola o valor quando pedir
gh secret set GCP_CREDENTIALS < gcp-key.json
gh variable set GCP_REGION --body southamerica-east1
```

**Secrets**

| Nome | Obrigatório | Usado por | Origem |
|---|---|---|---|
| `GCP_CREDENTIALS` | Sim | Deploy Backend | 3.4 |
| `AUTH_DATABASE_URL` | Sim | Deploy Backend | 3.2 |
| `MANAGEMENT_DATABASE_URL` | Sim | Deploy Backend | 3.2 |
| `FINANCIAL_DATABASE_URL` | Sim | Deploy Backend | 3.2 |
| `JWT_SECRET` | Sim | Deploy Backend | `openssl rand -base64 48`. Trocar depois derruba todas as sessões. |
| `ADMIN_USERNAME` | Sim | Deploy Backend (migração do auth) | ex.: `admin` |
| `ADMIN_EMAIL` | Sim | Deploy Backend (migração do auth) | e-mail de login do primeiro admin |
| `ADMIN_PASSWORD` | Sim | Deploy Backend (migração do auth) | senha forte; só vale enquanto não houver usuários |
| `CLOUDFLARE_API_TOKEN` | Sim | CI/CD | 3.5 |
| `CLOUDFLARE_ACCOUNT_ID` | Sim | CI/CD | 3.5 |
| `CLOUDFLARE_PROJECT_NAME` | Sim | CI/CD | 3.5 |
| `RELEASE_PLEASE_TOKEN` | Recomendado | CI/CD (release-please) | token descrito acima |
| `S3_ENDPOINT` | Não | Deploy Backend | 3.3. Vazio desliga o armazenamento de anexos. |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_REGION` | Se `S3_ENDPOINT` existir | Deploy Backend | 3.3 |

**Variables**

| Nome | Exemplo |
|---|---|
| `GCP_PROJECT_ID` | `mdca-prod` |
| `GCP_REGION` | `southamerica-east1` |

### 3.7 Primeiro deploy

1. Confirme que todos os secrets e variables da etapa 3.6 existem: `gh secret list` e `gh variable list`.
2. Back: **Actions → Deploy Backend → Run workflow**. Ele constrói, migra e sobe os 3 serviços na versão atual do manifest.
3. Front: faça o merge do PR **chore: release main** (aberto pelo release-please). O CI/CD publica o front no Pages.
4. Faça a verificação abaixo.

Os deploys seguintes acontecem a cada PR de release mergeado. O release-please só abre esse PR para commits `feat`/`fix` com o escopo do serviço (veja o README).

### 3.8 Verificação

```bash
for s in auth-service management-service financial-service; do
  curl -fsS "$(gcloud run services describe $s --region $REGION --format='value(status.url)')/health"; echo
done
```

1. Abra `https://mdca.pages.dev` (ou o domínio customizado do Pages).
2. Entre com `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
3. Abra uma tela da gestão (ex.: projetos) e uma do financeiro (ex.: lançamentos). As duas devem carregar sem erro.
4. Com R2 configurado: anexe um arquivo a um lançamento e abra o link do anexo.

---

## 4. Variáveis de ambiente dos serviços

O Deploy Backend preenche estas variáveis no Cloud Run. No Compose, elas vêm do `docker-compose.yml` e do arquivo de variáveis (`.env` ou `prod/.env`).

| Serviço | Variável | Obrigatória | Padrão / observação |
|---|---|---|---|
| auth | `DATABASE_URL` | Sim | — |
| auth | `JWT_SECRET` | Sim | — |
| auth | `HTTP_PORT` | Não | `8082` |
| auth | `ACCESS_TOKEN_EXPIRES` / `REFRESH_TOKEN_EXPIRES` | Não | `900` / `86400` s |
| auth (migração) | `ADMIN_USERNAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Na prática | `admin` / `admin@example.com` / `change-me-admin` |
| management | `DATABASE_URL` | Sim | ou `POSTGRES_HOST/PORT/USER/PASSWORD/DB` |
| management | `AUTH_SERV_URL` | Sim fora do Compose | `http://auth-service:8082/api/v1` (com `/api/v1`) |
| management | `APP_ENV` | Não | `development`; use `production` |
| management | `LOG_LEVEL` | Não | `INFO` |
| financial | `DATABASE_URL` | Sim | — |
| financial | `AUTH_API_URL` | Sim | sem `/api/v1` |
| financial | `MANAGEMENT_SERVICE_URL` | Sim fora do Compose | `http://localhost:8081` |
| financial | `HTTP_PORT` | Não | `8080` |
| financial | `AUTH_SERVICE_TIMEOUT` | Não | `5s` |
| financial | `S3_ENDPOINT` | Não | vazio desliga anexos; formato `host[:porta]` |
| financial | `S3_ACCESS_KEY` / `S3_SECRET_KEY` | Se `S3_ENDPOINT` | — |
| financial | `S3_BUCKET` / `S3_REGION` / `S3_USE_SSL` | Não | `attachments` / `us-east-1` / `false` |
| financial | `S3_PUBLIC_ENDPOINT` | Não | host dos links de download, quando diferente de `S3_ENDPOINT` |
| financial | `ATTACHMENT_CLEANUP_INTERVAL` | Não | `5m` |
| Pages Function | `AUTH_API_URL` / `GESTAO_API_URL` / `FINANCEIRO_API_URL` | Sim | URLs do Cloud Run, sem caminho |

---

## 5. Problemas comuns

| Sintoma | Causa | Correção |
|---|---|---|
| auth ou financial não sobe; o log cita `channel_binding` | Parâmetro da string do Neon que o driver Go não trata | Remova `&channel_binding=require` do secret |
| financial: `prepare attachments bucket: ... AccessDenied` | Token do R2 sem acesso ao bucket | Recrie o token restrito ao bucket certo; se persistir, use *Admin Read & Write* |
| Front responde `500` com `{"error": ...}` em `/api/*` | Variável da Pages Function ausente | Etapa 3.5, passo 2, e *Retry deployment* |
| Front carrega, mas o login falha com `404` | URL do Cloud Run errada na Pages Function | Compare com `gcloud run services list` |
| Deploy Backend: `denied` no `docker push` | Repositório `mdca` ausente, ou falta `roles/artifactregistry.writer` | Etapa 3.4 |
| `wrangler pages deploy`: projeto não encontrado | Projeto do Pages não criado | Etapa 3.5, passo 1 |
| PR de release sem checks | Secret `RELEASE_PLEASE_TOKEN` ausente | Etapa 3.6 |
| `make up:prod`: `required variable ... is missing a value` | Campo vazio em `prod/.env` | Preencha o campo indicado |
| Servidor único: `Blocked request. This host is not allowed` | `prod/Caddyfile` sem `header_up Host localhost` | Restaure o arquivo do repo |
| Login com o admin falha após trocar `ADMIN_PASSWORD` | O admin só é criado com a tabela de usuários vazia | Troque a senha pela aplicação |
