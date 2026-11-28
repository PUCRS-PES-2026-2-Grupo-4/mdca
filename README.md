# MDCA

## Serviços

| Serviço | Diretório | Descrição |
|---|---|---|
| `financial-service` | `services/financial-service/` | Serviço financeiro (Go) |
| `management-service` | `services/management-service/` | Serviço de gestão (Python) |
| `auth-service` | `services/auth-service/` | Serviço de autenticação (Go) |
| `frontend` | `services/frontend/` | Frontend da aplicação (Node/Vite) |

## Convenção de Commits

Este repositório utiliza [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) com **escopo obrigatório**. Um hook do git (`commit-msg`) valida a mensagem automaticamente antes de cada commit.

### Sintaxe

```
<tipo>(<escopo>): <descrição>

[corpo opcional]

[rodapé(s) opcional(is)]
```

### Escopos válidos

O escopo **deve** ser um dos valores abaixo:

**Serviços** (geram release):
- `financial-service`
- `management-service`
- `auth-service`
- `frontend`

**Gerais** (sem release):
- `repo` — mudanças na raiz do projeto (configs, Makefile, etc.)
- `ci` — workflows, pipelines
- `docs` — documentação geral
- `infra` — docker-compose, infraestrutura

### Tipos permitidos

| Tipo | Efeito no versionamento |
|---|---|
| `feat` | Bump **minor** (0.1.0 → 0.2.0) |
| `fix` | Bump **patch** (0.1.0 → 0.1.1) |
| `docs` | Nenhum (sem release) |
| `style` | Nenhum |
| `refactor` | Nenhum |
| `perf` | Nenhum |
| `test` | Nenhum |
| `chore` | Nenhum |
| `ci` | Nenhum |
| `build` | Nenhum |

> Para **breaking changes**, adicione `!` após o escopo ou inclua `BREAKING CHANGE:` no rodapé. Isso gera um bump **major** (após v1.0).

### Exemplos

```bash
# ✅ Válidos — serviços
git commit -m "feat(financial-service): adiciona endpoint de relatórios"
git commit -m "fix(frontend): corrige renderização do dashboard"
git commit -m "docs(auth-service): atualiza README do serviço"
git commit -m "feat(management-service)!: altera schema do banco"

# ✅ Válidos — gerais
git commit -m "ci(ci): adiciona workflow de proteção da main"
git commit -m "chore(repo): atualiza .gitignore"
git commit -m "docs(docs): atualiza README principal"
git commit -m "fix(infra): corrige docker-compose"

# ❌ Inválidos
git commit -m "feat: sem escopo"                    # escopo obrigatório
git commit -m "feat(api): escopo inválido"          # escopo não reconhecido
git commit -m "adicionei coisas"                    # sem tipo nem escopo
```

## CI/CD

O pipeline é definido em `.github/workflows/ci-cd.yml` e opera em 4 etapas:

1. **Detecção de mudanças** — Identifica quais serviços foram alterados via análise de paths
2. **Build de teste** — Compila a imagem Docker dos serviços alterados **sem fazer push** (valida que o Dockerfile funciona)
3. **Release Please** — Cria/atualiza automaticamente um PR de release com changelog e bump de versão para cada serviço alterado
4. **Deploy do frontend** — Ao mergear o PR de release, publica o frontend no Cloudflare Pages

O backend é implantado por `.github/workflows/deploy-backend.yml`, chamado pelo CI/CD quando o PR de release cria release de algum serviço do back: build da imagem, push no Artifact Registry, migrações e deploy no Cloud Run. Configuração completa em [INSTALL.md](INSTALL.md).

### Versionamento

Cada serviço possui **versionamento independente**. O escopo do commit determina qual serviço recebe o bump:

```
feat(frontend): novo componente   →  frontend v0.2.0
fix(auth-service): corrige token  →  auth-service v0.1.1
```

Os arquivos de controle do release-please são:

- `release-please-config.json` — Configuração dos componentes
- `.release-please-manifest.json` — Versão atual de cada serviço

## Setup local

```bash
# Instalar dependências (inclui husky + commitlint)
npm install

# Subir todos os serviços
make up
```
