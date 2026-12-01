# Instalação e deploy

Três formas de rodar o MDCA:

| Ambiente | Front | Back | Banco | Anexos |
|---|---|---|---|---|
| [Local (desenvolvimento)](#1-ambiente-local-de-desenvolvimento) | `vite preview` (Docker) | Docker Compose | Postgres no Compose | RustFS no Compose |
| [Servidor único](#2-produção-em-servidor-único) | `vite preview` atrás do Caddy | Docker Compose | Postgres no Compose | RustFS no Compose |
| [Nuvem](#3-produção-em-nuvem-vercel--cloud-run--neon) | Vercel (estáticos + rewrites `/api`) | Google Cloud Run (imagens no Artifact Registry) | Neon, um banco por serviço | Cloudflare R2 (ou outro S3) |

| Serviço | Porta | Stack | Comando de migração |
|---|---|---|---|
| `auth-service` | 8082 | Go | `/app/auth-migrate up` (também cria o primeiro admin) |
| `management-service` | 8081 | Python | `python -m management_service.db.migrate up` |
| `financial-service` | 8080 | Go | `/app/financial-migrate up` |
| `frontend` | 3000 | React/Vite | — |

O front chama `/api/auth/*`, `/api/gestao/*` e `/api/financeiro/*`. Um proxy repassa cada prefixo ao serviço certo: o Vite no Compose, as rewrites da Vercel (`services/frontend/vercel.json`) na nuvem.

---

## 1. Ambiente local de desenvolvimento

Para desenvolver e testar na própria máquina. Não use em produção: as senhas e segredos são os padrões públicos do `docker-compose.yml`.

Requisitos: Docker com Compose v2, `make`, Git. Para desenvolver fora do Docker: Node 24, Go 1.26, Python 3.11 + `uv`.

- Docker: [instalação](https://docs.docker.com/get-started/get-docker/) (Docker Desktop no Windows e no macOS, Docker Engine no Linux). No Linux, o Compose v2 é um [plugin à parte](https://docs.docker.com/compose/install/linux/); o Docker Desktop já o inclui.
- `make` e Git no Debian e no Ubuntu: `sudo apt install make git`. Git em outros sistemas: [downloads](https://git-scm.com/downloads).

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
- O Caddy (`prod/Caddyfile`) atende as portas 80 e 443, com HTTPS automático (modo de certificado na [seção 2.3](#23-certificado-https)).

| Arquivo | Versionado | Conteúdo |
|---|---|---|
| `prod/docker-compose.prod.yml` | Sim | Override do Compose |
| `prod/Caddyfile` | Sim | Proxy reverso: `APP_DOMAIN` → front, `FILES_DOMAIN` → storage; TLS conforme `CADDY_TLS` |
| `prod/docker-compose.caddy-cloudflare.yml`, `prod/caddy-cloudflare/` | Sim | Caddy com o módulo DNS da Cloudflare; o `make up:prod` inclui só com `CADDY_TLS=cloudflare` |
| `prod/.env.example` | Sim | Modelo de variáveis, sem segredos |
| `prod/.env` | **Não** (`.gitignore`) | Seus valores reais |

### 2.1 Requisitos

- Linux com Docker Engine e Compose **≥ 2.24.4** (necessário para [`!reset`](https://docs.docker.com/reference/compose-file/merge/)), `make` e Git. Mínimo sugerido: 2 vCPU, 4 GB RAM.
  - Docker Engine e Compose: [repositório oficial do Docker](https://docs.docker.com/engine/install/); o comando de instalação já inclui o plugin do Compose. Os pacotes da distro podem trazer um Compose antigo (Debian 12: v1, 1.29.2).
  - `make` e Git no Debian e no Ubuntu: `sudo apt install make git`.
- Docker habilitado no boot: `sudo systemctl enable --now docker` ([pós-instalação](https://docs.docker.com/engine/install/linux-postinstall/)). Algumas distros não habilitam na instalação; sem isso, a stack não volta após reboot.
- Dois domínios apontando (registro A/AAAA) para o servidor: um para a aplicação (`app.exemplo.org`) e um para os anexos (`arquivos.exemplo.org`).
- Caminho padrão (`CADDY_TLS=acme`): **IP público**, com as portas 80 e 443 abertas para a internet. Nenhuma outra porta precisa ficar aberta. Com IP de LAN ou VPN, veja a [seção 2.3](#23-certificado-https).

### 2.2 Instalar

```bash
git clone <url-do-repo> mdca && cd mdca
cp prod/.env.example prod/.env
nano prod/.env               # preencha domínios, senhas e segredos (openssl rand -hex 24)
make up:prod
```

Na primeira subida, o Caddy emite os certificados. Para isso, o DNS já precisa apontar para o servidor e o modo de `CADDY_TLS` precisa servir para o IP dele ([seção 2.3](#23-certificado-https)). Depois, abra `https://<APP_DOMAIN>` e entre com `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

### 2.3 Certificado HTTPS

`CADDY_TLS` em `prod/.env` escolhe como o Caddy obtém o certificado. Os **dois** domínios precisam de certificado, porque o link de anexo redireciona para `https://<FILES_DOMAIN>`. Sem certificado, a porta 443 falha no handshake e a 80 só redireciona para HTTPS: a aplicação fica inacessível.

| `CADDY_TLS` | IP do servidor | Certificado |
|---|---|---|
| `acme` (padrão) | Público, 80/443 abertas | Let's Encrypt via HTTP-01/TLS-ALPN-01 |
| `cloudflare` | Não público (LAN, VPN), DNS na Cloudflare | Let's Encrypt via DNS-01, válido sem expor portas |
| `internal` | Não público, sem API de DNS, ou só teste | CA própria do Caddy; o navegador avisa até confiar no root |

Com IP privado (RFC 1918) ou de CGNAT (`100.64.0.0/10`), a Let's Encrypt recusa o modo `acme` antes de tentar conectar: `no valid A records found for <domínio>`.

<details>
<summary><b>A — IP público (<code>CADDY_TLS=acme</code>)</b></summary>

1. Aponte os dois domínios para o IP público do servidor.
2. Deixe `CADDY_TLS=acme` em `prod/.env` (ou omita a variável).
3. `make up:prod`.

</details>

<details>
<summary><b>B — IP não público com DNS na Cloudflare (<code>CADDY_TLS=cloudflare</code>)</b></summary>

1. **Cloudflare → My Profile → API Tokens → Create Token → Custom token**: permissão *Zone → DNS → Edit*, com *Zone Resources* restrito à zona do domínio.
2. Deixe os registros dos dois domínios como **DNS only** (nuvem cinza). O proxy da Cloudflare não alcança IP de LAN ou VPN.
3. Em `prod/.env`: `CADDY_TLS=cloudflare` e `CLOUDFLARE_API_TOKEN=<token>`.
4. `make up:prod`. O comando inclui `prod/docker-compose.caddy-cloudflare.yml` e faz o build do Caddy 2.11.9 com `caddy-dns/cloudflare` v0.2.4. O primeiro build leva alguns minutos e precisa de internet.

- O Caddy confere o registro TXT do desafio em `1.1.1.1`, porque o resolver local (ex.: o DNS de uma VPN) pode não enxergar o registro.
- Não validado com certificado real: a validação deste guia não teve um token da Cloudflare. O build da imagem e a configuração gerada (desafio DNS nos dois domínios) foram conferidos.
- Servidor numa VM atrás de outro host: veja a nota de rede abaixo.

</details>

<details>
<summary><b>C — IP não público, CA própria (<code>CADDY_TLS=internal</code>)</b></summary>

1. Em `prod/.env`: `CADDY_TLS=internal`.
2. `make up:prod`.
3. Para os clientes confiarem, instale o root da CA no sistema ou no navegador:
   ```bash
   docker compose --env-file prod/.env -f docker-compose.yml -f prod/docker-compose.prod.yml \
     exec caddy cat /data/caddy/pki/authorities/local/root.crt > mdca-root.crt
   ```
4. Sem instalar o root, aceite o aviso nos **dois** domínios: abra `https://<FILES_DOMAIN>/` uma vez. Sem isso, o download de anexo falha.

- Servidor numa VM atrás de outro host: veja a nota de rede abaixo.

</details>

<details>
<summary><b>Nota de rede (B e C) — servidor numa VM atrás de outro host</b></summary>

Topologia: o DNS aponta para o IP do host na LAN ou VPN. O host repassa 80/443 para a VM, que fica na rede NAT do libvirt. No host, com `socat` instalado:

```bash
sudo systemd-run --unit=mdca-socat-80  socat TCP-LISTEN:80,bind=<IP_HOST>,fork,reuseaddr  TCP:<IP_VM>:80
sudo systemd-run --unit=mdca-socat-443 socat TCP-LISTEN:443,bind=<IP_HOST>,fork,reuseaddr TCP:<IP_VM>:443
```

- As unidades são transitórias: somem no reboot do host. Para persistir, use unit files ou DNAT com nftables. O DNAT conflita com as regras do libvirt para a rede NAT.
- O Caddy vê o IP do host, não o do cliente. HTTP/3 (UDP 443) não é repassado.
- Fixe o IP da VM com uma reserva DHCP: `virsh net-update default add ip-dhcp-host "<host mac='…' ip='…'/>" --live --config`.

</details>

### 2.4 Operar

```bash
PROD="docker compose $(make -s prod-compose-args)"
```

`make prod-compose-args` imprime os mesmos `-f` do `make up:prod`, inclusive o override da Cloudflare com `CADDY_TLS=cloudflare`. Depois de mudar `CADDY_TLS`, defina `$PROD` de novo.

| Tarefa | Comando |
|---|---|
| Atualizar | `git pull && make up:prod` (as migrações rodam a cada subida) |
| Logs | `$PROD logs -f` |
| Parar | `$PROD down` |
| Backup do banco | `$PROD exec db pg_dump -U <POSTGRES_USER> <POSTGRES_DB> > backup.sql` |
| Reverter a última migração | `$PROD run --rm --no-deps <financial-migrate\|auth-migrate\|management-migrate> down` |
| Status das migrações da gestão | `$PROD run --rm --no-deps management-migrate status` |

- Faça backup também do volume `storage_data` (anexos).
- Com `prod/.env` presente, o `make` recusa os alvos de dev, que usam o mesmo projeto Compose da produção: `up`, `down`, `restart`, `reset-database`, `seed-management`, `migrate`, `migrate-auth`, `migrate-management` (e os `-down`), `migrate-management-status`. Use o `$PROD` da tabela. `logs`, `ps`, `db-shell` e `build` continuam liberados.
- Não rode o seed em produção. O `management-seed` do `$PROD` usa `APP_ENV=production`, que bloqueia o seed antes de conectar no banco, e não depende de nenhum serviço, então não roda migrações.
- `prod/.env` define `APP_ENV=production`, que também bloqueia o seed sem o override de prod. Num servidor já configurado, acrescente essa linha ao `prod/.env`.

Os links de anexo saem como `http://<FILES_DOMAIN>/...`, porque o storage interno não usa TLS. O Caddy redireciona para HTTPS, e a assinatura continua válida, porque ela cobre o host, não o esquema. Teste um upload e um download depois da primeira subida.

---

## 3. Produção em nuvem (Vercel + Cloud Run + Neon)

Fluxo automático depois da configuração:

```mermaid
flowchart LR
  REL[merge do PR de release] --> RP[CI/CD: release-please]
  RP -->|release do front| VERCEL[deploy-frontend → Vercel]
  DEP -.->|URLs dos serviços| VERCEL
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
| Vercel | Front | Plano Hobby (uso não comercial) |
| Cloudflare | R2 | Plano Free |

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

Com o [gcloud CLI](https://docs.cloud.google.com/sdk/docs/install-sdk) instalado:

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

### 3.5 Vercel (front)

A Vercel serve o `dist` e faz o papel do proxy do Vite: as rewrites de `services/frontend/vercel.json` repassam `/api/<serviço>/*` ao Cloud Run. O navegador só fala com o domínio do front, então os serviços não precisam de CORS.

1. Crie o projeto e ligue a pasta do front a ele ([Vercel CLI](https://vercel.com/docs/cli)):
   ```bash
   cd services/frontend
   npx vercel@68 login
   npx vercel@68 link        # "Link to existing project?" → No; nome: mdca
   cat .vercel/project.json  # orgId e projectId
   ```
   Não conecte o repositório do GitHub ao projeto. O deploy é só pelo CI/CD: um build da Vercel a partir do Git sairia com as rewrites sem as URLs. Deixe *Root Directory* vazio; framework, build e saída vêm do `vercel.json`.
2. **Account Settings → Tokens → Create Token**, com escopo no time (ou conta) do projeto.
3. URLs dos serviços: use a URL determinística do Cloud Run, `https://<serviço>-<PROJECT_NUMBER>.<REGION>.run.app`. Depois do primeiro deploy do back, confira com `gcloud run services list --format='value(URL)'`.

| Secret 🔑 | Valor |
|---|---|
| `VERCEL_TOKEN` | O token do passo 2 |
| `VERCEL_ORG_ID` | `orgId` de `.vercel/project.json` |
| `VERCEL_PROJECT_ID` | `projectId` de `.vercel/project.json` |

| Variable 🔑 | Valor |
|---|---|
| `AUTH_API_URL` | `https://auth-service-<PROJECT_NUMBER>.southamerica-east1.run.app` |
| `GESTAO_API_URL` | `https://management-service-<PROJECT_NUMBER>.southamerica-east1.run.app` |
| `FINANCEIRO_API_URL` | `https://financial-service-<PROJECT_NUMBER>.southamerica-east1.run.app` |

No deploy, o job `deploy-frontend` grava as três URLs no `vercel.json` e roda `vercel pull`, `vercel build` e `vercel deploy --prebuilt`. Quando o Deploy Backend roda no mesmo merge, as URLs vêm dele; senão, das variables. Uma mudança nelas só vale a partir do próximo deploy do front (**Actions → CI/CD → Re-run jobs**).

O build do front não precisa de variável. `services/frontend/.env.production` já desliga o mock, e o padrão `VITE_API_URL=/api` aponta para as rewrites.

### 3.6 Secrets e variables do GitHub

**Token do release-please (recomendado).** Um PR aberto com o `GITHUB_TOKEN` padrão não dispara workflows, então o PR de release fica sem checks. Para que a CI rode nesse PR:

1. **GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token.**
2. *Resource owner*: a organização dona do repo. *Repository access*: só este repo.
3. Permissões *Read and write* em **Contents**, **Pull requests** e **Issues**.
4. Salve o token como o secret `RELEASE_PLEASE_TOKEN`.

Se a organização não aceitar fine-grained tokens, um admin precisa liberar em *Settings → Personal access tokens*. Sem esse secret, o workflow usa o `GITHUB_TOKEN`, e o PR de release continua sem checks.

Cadastre tudo em **Settings → Secrets and variables → Actions**, ou pelo [`gh`](https://cli.github.com/):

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
| `VERCEL_TOKEN` | Sim | CI/CD | 3.5 |
| `VERCEL_ORG_ID` | Sim | CI/CD | 3.5 |
| `VERCEL_PROJECT_ID` | Sim | CI/CD | 3.5 |
| `RELEASE_PLEASE_TOKEN` | Recomendado | CI/CD (release-please) | token descrito acima |
| `S3_ENDPOINT` | Não | Deploy Backend | 3.3. Vazio desliga o armazenamento de anexos. |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_REGION` | Se `S3_ENDPOINT` existir | Deploy Backend | 3.3 |

**Variables**

| Nome | Exemplo |
|---|---|
| `GCP_PROJECT_ID` | `mdca-prod` |
| `GCP_REGION` | `southamerica-east1` |
| `AUTH_API_URL`, `GESTAO_API_URL`, `FINANCEIRO_API_URL` | 3.5 |

### 3.7 Primeiro deploy

1. Confirme que todos os secrets e variables da etapa 3.6 existem: `gh secret list` e `gh variable list`.
2. Back: **Actions → Deploy Backend → Run workflow**. Ele constrói, migra e sobe os 3 serviços na versão atual do manifest.
3. Front: faça o merge do PR **chore: release main** (aberto pelo release-please). O CI/CD publica o front na Vercel.
4. Faça a verificação abaixo.

Os deploys seguintes acontecem a cada PR de release mergeado. O release-please só abre esse PR para commits `feat`/`fix` com o escopo do serviço (veja o README).

### 3.8 Verificação

```bash
for s in auth-service management-service financial-service; do
  curl -fsS "$(gcloud run services describe $s --region $REGION --format='value(status.url)')/health"; echo
done
```

1. Abra `https://mdca.vercel.app` (ou o domínio customizado do projeto na Vercel).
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
| auth | `GIN_MODE` | Não | `debug`; use `release` |
| auth (migração) | `ADMIN_USERNAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Na prática | `admin` / `admin@example.com` / `change-me-admin` |
| management | `DATABASE_URL` | Sim | ou `POSTGRES_HOST/PORT/USER/PASSWORD/DB` |
| management | `AUTH_API_URL` | Sim fora do Compose | `http://auth-service:8082`; sem `/api/v1` |
| management | `AUTH_SERV_URL` | Até o #302 | legado, com `/api/v1`; o #302 passa a ler `AUTH_API_URL` |
| management | `AUTH_TIMEOUT_SECONDS` | Não | `3.0` |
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
| financial | `GIN_MODE` | Não | `debug`; use `release` |
| front (variables do GitHub → `vercel.json`) | `AUTH_API_URL` / `GESTAO_API_URL` / `FINANCEIRO_API_URL` | Sim | URLs do Cloud Run, sem caminho |

---

## 5. Problemas comuns

| Sintoma | Causa | Correção |
|---|---|---|
| auth ou financial não sobe; o log cita `channel_binding` | Parâmetro da string do Neon que o driver Go não trata | Remova `&channel_binding=require` do secret |
| financial: `prepare attachments bucket: ... AccessDenied` | Token do R2 sem acesso ao bucket | Recrie o token restrito ao bucket certo; se persistir, use *Admin Read & Write* |
| `deploy-frontend` falha em *Fill /api proxy destinations* | Variable `*_API_URL` ausente no GitHub | Etapa 3.5, passo 3 |
| Front carrega, mas o login falha com `404` ou `ROUTER_EXTERNAL_TARGET_ERROR` | URL do Cloud Run errada nas variables | Compare com `gcloud run services list` e rode o `deploy-frontend` de novo |
| Deploy Backend: `denied` no `docker push` | Repositório `mdca` ausente, ou falta `roles/artifactregistry.writer` | Etapa 3.4 |
| `vercel pull`: projeto não encontrado | `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` errados, ou token sem acesso ao time | Etapa 3.5, passos 1 e 2 |
| PR de release sem checks | Secret `RELEASE_PLEASE_TOKEN` ausente | Etapa 3.6 |
| `make up:prod`: `required variable ... is missing a value` | Campo vazio em `prod/.env` | Preencha o campo indicado |
| Log do Caddy: `no valid A records found for <domínio>` | `CADDY_TLS=acme` com IP de LAN, VPN ou privado | `CADDY_TLS=cloudflare` ou `internal` (seção 2.3) |
| Servidor único: 443 com `tlsv1 alert internal error`, 80 só responde `308` | O Caddy não obteve certificado | `docker compose ... logs caddy`; seção 2.3 |
| Log do Caddy: `module not registered: dns.providers.cloudflare` | Compose rodado sem `prod/docker-compose.caddy-cloudflare.yml` | Suba com `make up:prod`; defina `$PROD` de novo (seção 2.4) |
| `CADDY_TLS=internal`: download de anexo falha | Aviso do certificado não aceito em `FILES_DOMAIN` | Instale o root da CA ou abra `https://<FILES_DOMAIN>/` uma vez |
| Servidor único: `Blocked request. This host is not allowed` | `prod/Caddyfile` sem `header_up Host localhost` | Restaure o arquivo do repo |
| Login com o admin falha após trocar `ADMIN_PASSWORD` | O admin só é criado com a tabela de usuários vazia | Troque a senha pela aplicação |
