# MDCA — Frontend

Aplicação web do MDCA, construída com **React + TypeScript + Vite**.

| Responsabilidade | Ferramenta |
|------------------|-----------|
| Rotas | [TanStack Router](https://tanstack.com/router) |
| Chamadas ao backend / cache | [TanStack Query](https://tanstack.com/query) |
| Componentes e temas | [daisyUI](https://daisyui.com) (sobre Tailwind CSS) |
| Geração de UI assistida por IA | [daisyUI Blueprint](https://daisyui.com/blueprint/) (MCP server, opcional) |

> Este projeto é compartilhado. Antes de criar um arquivo novo, confira se ele segue a
> estrutura e as convenções descritas aqui.

## Como rodar

```bash
npm install
npm run dev     # servidor de desenvolvimento
npm run build   # checagem de tipos + build de produção
npm run lint
```

## Estrutura de pastas

```
frontend/
└── src/
    ├── main.tsx              # ponto de entrada: monta o React e importa os estilos globais
    ├── app.tsx               # providers globais (QueryClientProvider, RouterProvider)
    ├── router.tsx            # cria o router e junta as rotas de cada domínio
    ├── root-route.tsx        # rota raiz (pai de todos os route.tsx) e tipo do contexto do router
    │
    ├── api/                  # TODAS as chamadas ao backend
    │   ├── client/           # cliente HTTP compartilhado
    │   │   ├── index.ts
    │   │   └── query-client.ts   # instância única do QueryClient (TanStack Query)
    │   └── services/         # APIs do backend separadas por domínio
    │       ├── auth/
    │       ├── financeiro/
    │       │   └── lancamentos/
    │       │       └── criar-lancamento.ts
    │       ├── gestao/
    │       └── projetos/
    │           └── equipes/
    │
    ├── pages/                # telas, cada domínio com sua rota
    │   ├── login/
    │   │   ├── route.tsx
    │   │   ├── index.tsx
    │   │   └── styles.css
    │   ├── financeiro/
    │   │   ├── route.tsx
    │   │   ├── visao-geral/      # cada tela: index.tsx + styles.css
    │   │   ├── lancamentos/
    │   │   ├── pendencias/
    │   │   ├── orcamento/
    │   │   ├── parceiros/
    │   │   ├── relatorios/
    │   │   └── auditoria/
    │   └── gestao/
    │       ├── route.tsx
    │       ├── visao-geral/
    │       ├── projetos/
    │       ├── beneficiarios/
    │       └── equipe/
    │
    ├── components/           # componentes compartilhados, agrupados por tipo
    │   ├── brand/logo/
    │   ├── buttons/button/
    │   ├── cards/
    │   │   ├── card/
    │   │   └── option-card/
    │   ├── icons/
    │   │   ├── grid-icon/
    │   │   └── money-icon/
    │   ├── inputs/text-field/
    │   ├── toggles/theme-toggle/
    │   ├── tables/
    │   ├── charts/
    │   └── dropdown/
    │
    └── styles/               # estilos globais e temas da UI
        ├── index.css         # importa Tailwind, daisyUI, temas e fontes
        └── themes/
            ├── dark.css      # tema padrão
            └── light.css
```

---

### `api/` — chamadas ao backend

Tudo o que fala com o backend fica aqui. **Páginas e componentes nunca chamam `fetch`
diretamente**: eles usam as funções de `api/services` (normalmente via TanStack Query).

#### `api/client/`

Implementação do **serviço HTTP compartilhado**. É o único lugar que conhece:

- a URL base da API (`import.meta.env.VITE_API_URL`);
- headers padrão (`Content-Type`, token de autenticação);
- tratamento de erros HTTP e parse das respostas.

Se algo vale para todas as requisições, entra aqui, e não em cada service.

#### `api/services/`

APIs do backend **separadas por domínio**, espelhando os serviços do backend
(`auth`, `financeiro`, `gestao`, `projetos`...). Dentro de cada domínio, subpastas agrupam
os recursos (ex.: `financeiro/lancamentos`, `projetos/equipes`).

- Um arquivo por operação, com nome em kebab-case descrevendo a ação:
  `criar-lancamento.ts`, `listar-lancamentos.ts`, `remover-equipe.ts`.
- Cada arquivo usa o `client` e exporta a função da chamada e os tipos de
  requisição/resposta. Para leituras, exporte também as `queryOptions` do TanStack Query,
  para que páginas e loaders de rota usem a mesma query key.

```
api/services/financeiro/lancamentos/
├── criar-lancamento.ts      # mutation
└── listar-lancamentos.ts    # query (função + queryOptions)
```

---

### `pages/` — telas

Implementação das telas da aplicação. **Cada domínio em `pages/<domínio>/` tem sua própria
rota**, definida em `route.tsx`.

- `pages/<domínio>/route.tsx`: define as rotas do domínio (TanStack Router, code-based
  routing) e as sub-rotas das telas dentro dele.
- `pages/<domínio>/<tela>/index.tsx`: componente da tela.
- `pages/<domínio>/<tela>/styles.css`: estilos específicos da tela, só quando daisyUI e as
  classes do Tailwind não bastam.

O `src/router.tsx` **não define telas**. Ele só junta os `route.tsx` de cada domínio abaixo
da rota raiz e cria o router. A rota raiz fica em `src/root-route.tsx`, e não no
`router.tsx`, para os `route.tsx` importarem dela sem criar import circular.

| URL | Tela |
|-----|------|
| `/` | redireciona para `/login` |
| `/login` | `pages/login` |
| `/financeiro` | redireciona para `/financeiro/visao-geral` |
| `/financeiro/visao-geral` | `pages/financeiro/visao-geral` |
| `/financeiro/lancamentos` | `pages/financeiro/lancamentos` |
| `/financeiro/pendencias` | `pages/financeiro/pendencias` |
| `/financeiro/orcamento` | `pages/financeiro/orcamento` |
| `/financeiro/parceiros` | `pages/financeiro/parceiros` |
| `/financeiro/relatorios` | `pages/financeiro/relatorios` |
| `/financeiro/auditoria` | `pages/financeiro/auditoria` |
| `/gestao` | redireciona para `/gestao/visao-geral` |
| `/gestao/visao-geral` | `pages/gestao/visao-geral` |
| `/gestao/projetos` | `pages/gestao/projetos` |
| `/gestao/beneficiarios` | `pages/gestao/beneficiarios` |
| `/gestao/equipe` | `pages/gestao/equipe` |

Cada domínio tem uma rota de layout (`/financeiro`, `/gestao`) que renderiza um `<Outlet />`.
É nela que entra o layout compartilhado das telas do domínio, como a navegação lateral.

Para criar uma tela nova:

1. Crie `pages/<domínio>/<tela>/index.tsx`.
2. No `route.tsx` do domínio, crie a rota com `getParentRoute` apontando para o layout do
   domínio e adicione-a no `addChildren`.
3. Se o domínio for novo, crie `pages/<domínio>/route.tsx` com `getParentRoute: () => rootRoute`
   e adicione-o em `rootRoute.addChildren([...])` no `router.tsx`.

Os links são tipados: `<Link to="/financeiro/lancamentos" />` só compila se a rota existir.

Telas **compõem componentes de `components/`**. Se você está escrevendo um botão, tabela ou
dropdown dentro de uma página, ele provavelmente deveria estar em `components/`.

---

### `components/` — componentes compartilhados

Toda tela deve usar componentes compartilhados, implementados aqui sobre as classes do
daisyUI.

- **Cada subdiretório de `components/` é um tipo de componente**: `buttons/`, `tables/`,
  `charts/`, `dropdown/`...
- Dentro do tipo, cada componente tem sua pasta em kebab-case com `index.tsx` e, se preciso,
  `styles.css`: `components/buttons/button/index.tsx`.
- Estilize com as classes do daisyUI (`btn`, `card`, `input`, `fieldset`...) e utilitários
  do Tailwind. Variações de cor viram props (`color="primary"`), mapeadas para classes
  **completas** no componente: o Tailwind não gera classes montadas por concatenação, como
  `` `btn-${color}` ``.

| Componente | Uso |
|------------|-----|
| `brand/logo` | Logo da plataforma |
| `buttons/button` | Botão (`color`: `default`, `primary`, `secondary`, `neutral`; `block`) |
| `cards/card` | Container com fundo e borda do tema |
| `cards/option-card` | Card selecionável (radio) com ícone, título e cor |
| `icons/*` | Ícones SVG que usam `currentColor` |
| `inputs/text-field` | Campo de texto com label |
| `toggles/theme-toggle` | Alterna entre os temas `dark` e `light` |
- **Se nenhum componente existente atende o caso de uso**, crie um novo **aqui** (e não
  dentro da página), pensando que ele será reutilizado por outras telas:
  - receba dados e callbacks por props, sem chamar `api/` diretamente;
  - não use textos ou regras de negócio de um domínio específico;
  - use as cores do tema (veja abaixo), nunca cores fixas.
- Se o tipo ainda não existe, crie o subdiretório (ex.: `components/modals/`).

---

### `styles/` — temas e cores da UI

O daisyUI 5 define temas **em CSS** (não há `tailwind.config.js`). Por isso, as cores e os
tokens visuais compartilhados ficam em `src/styles/`.

#### `styles/index.css`

CSS global, importado uma única vez em `main.tsx`. Carrega o Tailwind, o plugin do daisyUI
(com `themes: false`, para usar só os temas do projeto), os temas e as fontes (`font-sans`
= DM Sans, `font-display` = Fraunces). As fontes são carregadas do Google Fonts no
`index.html`.

#### `styles/themes/<tema>.css`

Um arquivo por tema, com a paleta e os tokens da UI (cores, raios de borda, tamanhos). O
tema `dark` é o padrão. O `light` é aplicado pelo `theme-toggle`, via `theme-controller` do
daisyUI.

Cores semânticas, com os valores do protótipo do Figma:

| Token | Significado | Cor |
|-------|-------------|-----|
| `primary` | Gestão de Projetos | `#7D84B2` |
| `secondary` | Gestão Financeira | `#8DAB7F` |
| `accent` | destaque | `#CFEE9E` (dark) / `#8FA6BC` (light) |
| `info` | informativo | `#8FA6BC` |
| `error` | erros | `#E05555` |
| `base-100/200/300` | fundo da página / cards / campos | `#0A1128` `#111827` `#1A2235` (dark) |

Regras:

- **Mudou uma cor da marca? Altere só o arquivo do tema.** Nenhum componente ou página deve
  ter cor fixa (`#1d4ed8`, `bg-blue-700`...).
- Use as cores semânticas do daisyUI: classes `btn-primary`, `bg-base-200`,
  `text-error`... ou, em `styles.css`, as variáveis `var(--color-primary)`.
- Para um tema novo, crie `themes/<nome>.css` e importe-o em `styles/index.css`.

---

## Convenções gerais

- **Nomes de pastas e arquivos:** kebab-case (`visao-geral`, `option-card`,
  `criar-lancamento.ts`).
- **Componente de pasta:** o arquivo principal é sempre `index.tsx`. Estilos locais ficam
  em `styles.css`, ao lado dele.
- **Fluxo de dependências:** `pages → components` e `pages → api`. `components` não importa
  de `pages` nem de `api`.

## daisyUI Blueprint

O [Blueprint](https://daisyui.com/blueprint/) é um MCP server do daisyUI para agentes de IA
(Claude Code, Cursor...). Ele verifica a configuração do projeto, sugere layouts de página,
fornece a sintaxe correta dos componentes e revisa o código gerado.

É uma ferramenta de desenvolvimento, **não uma dependência do app**. Precisa de licença, e
cada integrante configura a sua chave no próprio agente. O código gerado com ele segue as
mesmas regras deste README: componentes em `components/`, cores só em `styles/themes/`.
