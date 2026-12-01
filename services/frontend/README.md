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
npm run dev        # servidor de desenvolvimento, falando com o backend real (proxy do Vite)
npm run dev:mock   # o mesmo, com o mock server no lugar do backend (veja `mocks/`)
npm run dev:auth   # mock server no financeiro, login no auth-service de verdade (veja "Autenticação")
npm run build      # checagem de tipos + build de produção
npm run lint
npm run test       # testes unitários (Vitest)
```

As dependências são instaladas pela raiz do repositório (o frontend é um workspace npm).
Ao adicionar ou atualizar um pacote, commite o `package-lock.json` da raiz junto.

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
    │       │   ├── auditoria/    # log de quem fez o quê nos lançamentos (buscar-auditoria.ts)
    │       │   ├── contas/       # contas e caixas por projeto: listar, criar, editar e excluir
    │       │   ├── lancamentos/
    │       │   │   └── criar-lancamento.ts
    │       │   ├── orcamentos/
    │       │   ├── referencias/  # categorias, contas, parceiros e projetos (filtros e selects)
    │       │   └── visao-geral/  # resumo agregado do mês (obter-resumo.ts)
    │       ├── gestao/
    │       └── projetos/
    │           └── equipes/
    │
    ├── pages/                # telas, cada domínio com sua rota
    │   ├── componentes/      # vitrine dos componentes (/componentes)
    │   ├── login/
    │   │   ├── route.tsx
    │   │   ├── index.tsx
    │   │   └── styles.css
    │   ├── recuperar-senha/  # recuperação de senha por e-mail (pública)
    │   ├── financeiro/
    │   │   ├── route.tsx
    │   │   ├── visao-geral/      # cada tela: index.tsx + styles.css
    │   │   ├── lancamentos/
    │   │   ├── pendencias/
    │   │   ├── orcamento/
    │   │   ├── parceiros/
    │   │   ├── contas/           # contas bancárias e caixas de cada projeto
    │   │   ├── relatorios/
    │   │   └── auditoria/
    │   └── gestao/
    │       ├── route.tsx
    │       ├── visao-geral/
    │       ├── projetos/
    │       ├── educandos/
    │       ├── equipe/
    │       ├── financiadores/
    │       ├── atividades/
    │       ├── comum/            # campos e detalhes de pessoa, linha expandida
    │       └── configuracoes-email/  # SMTP (só admin)
    │
    ├── lib/                  # funções puras compartilhadas (formatação, datas, regras)
    │
    ├── mocks/                # mock server (MSW): o backend de mentira, só com VITE_API_MOCK=1
    │   ├── browser.ts        # liga o mock no navegador (service worker)
    │   ├── node.ts           # o mesmo mock para os testes
    │   ├── db.ts             # banco em memória
    │   ├── semente.ts        # dados iniciais
    │   ├── relogio.ts        # o "hoje" do mock
    │   ├── falhas.ts         # erros forçados, para testar estados de erro
    │   ├── serializar.ts     # linhas do banco → formatos do contrato
    │   ├── auditoria.ts      # registra cada escrita num lançamento no log de auditoria
    │   ├── calculos/         # as contas que o backend faz (métricas, projeções…)
    │   └── handlers/         # rotas do contrato, um arquivo por recurso
    │
    ├── test/                 # setup dos testes (Vitest)
    │
    ├── components/           # componentes compartilhados, agrupados por tipo
    │   ├── badges/           # status-badge
    │   ├── brand/            # logo
    │   ├── buttons/          # button, icon-button
    │   ├── cards/            # card, option-card, stat-card
    │   ├── charts/           # bar-list
    │   ├── data-display/     # legend, progress-bar, detail-list
    │   ├── feedback/         # toast (provider + useToast), error-state
    │   ├── forms/            # form-section
    │   ├── filters/          # filter-bar, filter-menu, filter-chip, chip-group,
    │   │                     # period-stepper
    │   ├── icons/            # grid, money, pencil, trash, switch, logout
    │   ├── inputs/           # text-field, search-field, select, textarea,
    │   │                     # checkbox, switch, date-field, currency-field,
    │   │                     # segmented-control, file-input, field-message, captcha
    │   ├── layout/           # sidebar, page-header, action-bar, auth-layout
    │   ├── lists/            # list, list-row
    │   ├── modals/           # modal, confirm-dialog
    │   ├── tables/           # data-table
    │   └── toggles/          # theme-toggle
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

- a URL de cada serviço (`window.__MDCA_CONFIG__`, de `public/config.js`, que o deploy do
  Pages preenche); sem ela usa `import.meta.env.VITE_API_URL` ou `/api`, que em
  desenvolvimento é o proxy do Vite para os serviços;
- headers padrão (`Content-Type`, token de autenticação);
- tratamento de erros HTTP e parse das respostas.

Se algo vale para todas as requisições, entra aqui, e não em cada service.

```ts
import { api } from '../../../client/index.ts'

const lista = await api.get<TransactionSearchDto>('/financeiro/transactions/search', {
  query: { month: '2026-08', type: ['entrada', 'saida'] }, // vazios saem, listas viram "a,b"
  signal,
})
await api.post('/financeiro/transactions', dados)
```

- **Autenticação** (`sessao.ts`): com sessão aberta, toda requisição leva
  `Authorization: Bearer <access token>`. Num `401`, o cliente troca o refresh token por um
  access token novo (`POST /auth/refresh`) e repete a requisição uma vez; se a troca for
  recusada, a sessão é encerrada e o app volta para o login. Services e telas não lidam com
  token: veja "Autenticação", abaixo.
- **Erros:** toda falha vira um `ApiError`, com `status` e a mensagem que o backend mandou em
  `{ "error": "…" }`. `status` 0 significa que a requisição nem chegou ao servidor. Para o
  texto da tela, use `mensagemDeErro(erro)`.
- **Novas tentativas** (`query-client.ts`): erro respondido pelo servidor (4xx/5xx) **não**
  é repetido, porque a resposta seria a mesma; só falha de conexão é tentada de novo.
- **Estado de erro nas telas:** leitura que falha mostra o `feedback/error-state` no lugar
  do conteúdo; escrita que falha avisa por toast (`showToast(mensagemDeErro(erro), 'error')`).

#### `api/services/`

APIs do backend **separadas por domínio**, espelhando os serviços do backend
(`auth`, `financeiro`, `gestao`, `projetos`...). Dentro de cada domínio, subpastas agrupam
os recursos (ex.: `financeiro/lancamentos`, `projetos/equipes`).

- Um arquivo por operação, com nome em kebab-case descrevendo a ação:
  `criar-lancamento.ts`, `listar-lancamentos.ts`, `remover-equipe.ts`.
- Cada arquivo usa o `client` e exporta a função da chamada e os tipos de
  requisição/resposta. Para leituras, exporte também as `queryOptions` do TanStack Query,
  para que páginas e loaders de rota usem a mesma query key.
- **O formato da API não sai de `api/`.** O contrato do financeiro
  (`docs/api/financeiro-rotas.md`) usa nomes em inglês e dinheiro como string decimal; esses
  formatos ficam em `financeiro/contrato.ts` (tipos `*Dto`). Cada recurso tem um
  `adaptar-<recurso>.ts` que converte para o tipo de domínio (`types.ts`, em português e com
  número), usando as conversões comuns de `financeiro/adaptadores.ts`. As páginas só veem o
  tipo de domínio.
- Mutations do financeiro invalidam o domínio inteiro com `invalidarFinanceiro(queryClient)`
  (`financeiro/invalidar.ts`): um lançamento mexe em visão geral, pendências e orçamentos.

```
api/services/financeiro/lancamentos/
├── criar-lancamento.ts      # mutation
└── listar-lancamentos.ts    # query (função + queryOptions)
```

---

#### Autenticação

O login fala com o `auth-service` (`services/auth-service`, Swagger em `/swagger/index.html`)
pelo prefixo `/api/auth`, que o proxy do Vite encaminha para `http://localhost:8082/api/v1`
(mude com `AUTH_API_URL`). O serviço não tem CORS: o navegador só fala com ele pelo proxy.

- **`api/services/auth/`**: `entrar`, `sair` e `obterUsuario` (`GET /me`), mais
  `modulosPermitidos`, que traduz o papel em módulo: `finance` → Financeiro, `management` →
  Projetos, `admin` → os dois.
- **Sessão**: os dois tokens ficam no `localStorage` (`mdca:sessao`). Só `api/client` e
  `api/services/auth` gravam lá. Se a sessão acaba em outra aba (o usuário saiu ou ela
  expirou), as outras abas também vão ao login (evento `storage`, em `sessao.ts`).
- **Guarda de rotas** (`pages/exigir-sessao.ts`): é o `beforeLoad` das rotas de layout de
  `/financeiro` e `/gestao`. Sem sessão, vai para `/login?redirect=<url pedida>`; sem papel
  para o módulo, vai para o módulo que o usuário tem. Tela nova dentro de um módulo já nasce
  protegida; não repita a checagem na página.
- **Quem está logado**: os layouts usam `useSessao()` (`pages/usar-sessao.ts`), que entrega
  o usuário e o `encerrar` para a sidebar.
- **Tela só para um papel**: `exigirPapel('admin')` no `beforeLoad` da rota (ex.:
  `/gestao/configuracoes/email`, o SMTP). Sem o papel, volta para o início do módulo.
- **Recuperação de senha** (`/recuperar-senha`, pública como o login): e-mail + captcha
  ([ALTCHA](https://altcha.org) 2.x, `components/inputs/captcha`) → código de 6 dígitos →
  senha nova → `/login?senha=redefinida`. As etapas e o token ficam no estado da tela, nunca
  na URL. As rotas `/auth/password-reset/*` não tentam renovar sessão num 401.

Para testar contra o serviço de verdade, com o financeiro ainda no mock:

```bash
docker compose up -d --build db auth-migrate auth-service   # na raiz do repositório
npm run dev:auth
```

A migração cria o primeiro administrador (`ADMIN_EMAIL` / `ADMIN_PASSWORD`, com os padrões
de `services/auth-service/internal/platform/config/config.go`).

### `mocks/` — mock server

Para desenvolver e testar sem o backend, o frontend pode rodar contra um **mock server**
feito com [MSW](https://mswjs.io): um service worker intercepta as requisições para
`/api/financeiro/*` e `/api/auth/*` e responde seguindo o contrato de
`docs/api/financeiro-rotas.md` e o Swagger do auth-service. O resto do app (páginas,
TanStack Query, `api/client`, `api/services`) roda igual a produção: só muda quem responde.

```bash
npm run dev:mock                # liga o mock no servidor de desenvolvimento
npm run dev:auth                # mock só no financeiro: /api/auth/* vai ao auth-service
npm run build                   # build de produção: sem o mock, falando com o backend real
VITE_API_MOCK=1 npm run build   # build com o mock (ex.: demo do financeiro sem backend)
```

O mock liga com `VITE_API_MOCK=1` (é o que o `dev:mock` faz). Sem a flag, nada de `msw`
entra no bundle e as requisições vão para o backend real.

**O deploy vai sem o mock:** o mock só liga com `VITE_API_MOCK=1`, e nenhum build de
produção (GitHub Actions → Cloudflare, imagem Docker) passa essa variável; o
`.env.production` deixa isso explícito com `VITE_API_MOCK=0`. Para um build com o mock,
passe `VITE_API_MOCK=1` no ambiente, como acima: a variável do ambiente vence a do
`.env.production`, então não é preciso mexer no arquivo.

- **`handlers/`**: as rotas. Um arquivo por recurso do contrato, registrado em
  `handlers/index.ts`. Escreva o handler **a partir do contrato**, e não do que é conveniente
  para a tela; rota do financeiro sem handler responde `501`.
- **`calculos/`**: o que no backend seria regra de negócio (métricas dos cards, filtros de
  busca, projeções). **A tela não refaz essas contas**: ela mostra o que a API devolve, para
  o número ser o mesmo com o backend de verdade.
- **`db.ts` e `semente.ts`**: banco em memória, com ids numéricos e dinheiro em centavos,
  como o backend guarda. Vive só na aba: **recarregar a página volta para a semente**.
- **`auditoria.ts`**: toda escrita num lançamento (criar, editar, cancelar, reativar, excluir,
  restaurar, pagar) grava um registro com o usuário do access token. Excluir **não apaga**:
  o lançamento sai das leituras e pode ser restaurado na tela Auditoria.
- **`usuarios.ts` e `handlers/auth.ts`**: login, refresh, logout e `/me` do mock. Os
  usuários da semente são `admin@mdca.org`, `financeiro@mdca.org` e `projetos@mdca.org`,
  todos com a senha `mdca1234` (só existe no mock). `inativo@mdca.org` (inativo) e
  `banido@mdca.org` (banido), com a mesma senha, recebem `401` no login e no refresh,
  como no auth-service. No navegador, o financeiro do mock
  **exige o access token** (`handlers/exigir-token.ts`) e responde `401` quando ele vence,
  como um backend protegido; nos testes essa exigência fica desligada.
- **`recuperacao-de-senha.ts`**: a recuperação de senha e o SMTP do mock. O captcha é um
  desafio ALTCHA de verdade (resolve em instantes); o código enviado é sempre **`123456`**
  (aparece também no console do navegador). A espera entre pedidos cresce como no
  auth-service (60 s, 5 min, 15 min…), então pedir de novo antes da hora dá `429`. Como lá,
  um pedido novo invalida o código e o token anteriores, e redefinir a senha encerra as sessões
  do usuário (o refresh token dele deixa de valer). No SMTP,
  host terminado em `.invalid` simula o servidor de e-mail fora do ar (`502` no teste).
- **`relogio.ts`**: o mock roda com a data fixa de `2026-08-25`, para as telas e os testes
  serem previsíveis. As telas leem essa data pela API (`GET /today` e o `today` das
  respostas), nunca do relógio do navegador nem direto deste arquivo.
- **`falhas.ts`**: erros forçados, para ver os estados de erro sem inventar dado mágico.
  Com o mock ligado, no console do navegador:

  ```js
  __mdcaMock.falhar({ metodo: 'GET', caminho: '/transactions/search', status: 500 })
  __mdcaMock.falhar({ metodo: 'POST', caminho: '/transactions', status: 0 })  // rede fora do ar
  __mdcaMock.limpar()      // volta ao normal
  __mdcaMock.definirHoje('2026-09-10')  // muda o "hoje" do mock
  __mdcaMock.reiniciar()   // volta o banco para a semente e o relógio para o padrão
  ```

  Para falhar já na primeira requisição da tela, use a URL:
  `/financeiro/lancamentos?__falha=GET%20/transactions/search%20500`.

Regras:

- **Só o `main.tsx` liga o mock.** Páginas, componentes e `api/services` não importam de
  `mocks/`: conhecem o mock apenas pelo HTTP, como conheceriam o backend. O ESLint barra
  esse import (`no-restricted-imports`); as exceções são o `main.tsx` e os testes, que usam
  `mocks/falhas.ts` para armar erros.
- `db.ts`, `semente.ts`, `relogio.ts`, `usuarios.ts` e `falhas.ts` **não importam `msw`**: só `browser.ts`,
  `node.ts` e `handlers/` importam.
- Ao atualizar o `msw`, rode `npx msw init public --save` para regerar o
  `public/mockServiceWorker.js` na mesma versão.

#### Testes

Testes unitários ficam **ao lado do arquivo testado**, como `<arquivo>.test.ts`, e rodam com
`npm run test` (Vitest, ambiente Node). O `test/setup.ts` sobe o mesmo mock server via
`msw/node` e, depois de cada teste, volta o banco, o relógio e as falhas ao estado inicial.
Importe `describe`, `it` e `expect` de `vitest` (não há globais).

Testes de componente ficam em `<arquivo>.test.tsx`, com `// @vitest-environment jsdom` na
primeira linha, e usam o Testing Library. O `test/dom.tsx` desmonta entre os testes, faz o
`<dialog>` abrir e fechar no jsdom e oferece `renderizar()`, que envolve o componente no
TanStack Query e nos toasts.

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
| `/login` | `pages/login` — aceita `?redirect=<url do app>` (para onde voltar depois de entrar); quem já está logado é levado ao seu módulo |
| `/componentes` | `pages/componentes` — vitrine dos componentes |
| `/financeiro` | redireciona para `/financeiro/visao-geral` |
| `/financeiro/visao-geral` | `pages/financeiro/visao-geral` |
| `/financeiro/lancamentos` | `pages/financeiro/lancamentos` — aceita `?mes=aaaa-mm&categoriaId=&projetoId=&status=` como filtro inicial |
| `/financeiro/pendencias` | `pages/financeiro/pendencias` |
| `/financeiro/orcamento` | `pages/financeiro/orcamento` |
| `/financeiro/parceiros` | `pages/financeiro/parceiros` |
| `/financeiro/contas` | `pages/financeiro/contas` — contas e caixas; todo lançamento precisa de uma conta do seu projeto |
| `/financeiro/relatorios` | `pages/financeiro/relatorios` |
| `/financeiro/auditoria` | `pages/financeiro/auditoria` |
| `/gestao` | redireciona para `/gestao/visao-geral` |
| `/gestao/visao-geral` | `pages/gestao/visao-geral` |
| `/gestao/projetos` | `pages/gestao/projetos` |
| `/gestao/atividades` | `pages/gestao/atividades` |
| `/gestao/educandos` | `pages/gestao/educandos` |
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

Quando uma tela precisa abrir outra já filtrada, a rota de destino declara os filtros com
`validateSearch` (e descarta o que for inválido), e a tela lê com
`getRouteApi('<rota>').useSearch()`. Exemplo: a Visão Geral do financeiro abre
`/financeiro/lancamentos?mes=2026-08&categoriaId=7`. Referências vão na URL **pelo id**, e não
pelo nome: é o id que a API filtra.

As opções de filtro e de select do financeiro (categorias, projetos, contas e parceiros) vêm da
API, por `api/services/financeiro/referencias`. Nenhuma tela guarda essas listas fixas no
código. Quem precisa das quatro de uma vez usa o hook `pages/financeiro/use-referencias.ts`.
As contas são cadastradas na tela Contas (`api/services/financeiro/contas`); depois de cada
escrita ela recarrega o lookup de contas, para o select do formulário de lançamento.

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
- **Se nenhum componente existente atende o caso de uso**, crie um novo **aqui** (e não
  dentro da página), pensando que ele será reutilizado por outras telas.
- Se o tipo ainda não existe, crie o subdiretório (ex.: `components/modals/`).

#### Quando um componente é genérico

Um componente de `components/` não sabe o que está exibindo. Antes de abrir o PR, confira:

- **Teste do nome da prop:** se uma prop, um tipo ou um texto interno cita `lancamento`,
  `projeto`, `educandos`, `parceiro` ou qualquer outro conceito do domínio, o componente
  não é genérico. Ele recebe `items`, `columns`, `fields`, `options`, `value`.
- **Não chama o backend:** nada de `api/` nem de TanStack Query dentro do componente. Quem
  busca os dados é a página.
- **Não conhece rota nem URL:** não usa `useNavigate`, não lê search params e não guarda
  estado de filtro. O componente é controlado por `value` e `onChange`; a página decide o
  que fazer com isso, inclusive refletir na URL. A exceção é a navegação, que recebe os
  destinos por prop (`to`) e usa o `<Link>` do router.
- **Não converte regra de negócio:** mapear status para cor, calcular intervalo de datas ou
  formatar um registro do domínio é trabalho da página, ou de uma função em `lib/`.
- **Formato tem padrão, não valor fixo:** moeda e locale viram props com padrão
  (`currency="BRL"`, `locale="pt-BR"`), em vez de ficarem presos no componente.
- **Sem cor fixa:** use as cores do tema (veja abaixo).

Um componente que não passa nesses testes provavelmente é de tela, e deve ficar em
`pages/<domínio>/`. A exceção conhecida é `layout/`, que é específico da aplicação por
natureza: o shell e a navegação lateral conhecem os módulos do MDCA, mas ainda recebem os
itens por prop.

| Componente | Uso |
|------------|-----|
| `badges/status-badge` | Pílula de status (`color`, `variant`); a tela resolve a cor |
| `brand/logo` | Logo da plataforma |
| `buttons/button` | Botão (`color`, `variant`, `size`, `block`, `loading`) |
| `buttons/icon-button` | Botão só de ícone; `label` obrigatório vira `aria-label` |
| `cards/card` | Container com título e ações |
| `cards/option-card` | Card selecionável (radio) com ícone, título e cor |
| `cards/stat-card` | Indicador numérico (`label`, `value`, `sub`, `tone`) |
| `charts/bar-list` | Ranking em barras horizontais (`items`, `color`, `onItemClick`, `footer`) |
| `data-display/legend` | Item de legenda (bolinha + rótulo) |
| `data-display/detail-list` | Pares rótulo/valor em seções, para mostrar todos os campos de um registro (`sections`); valor vazio vira `—` |
| `data-display/file-gallery` | Galeria de arquivos: imagens com miniatura, os demais com link para abrir (`files`, `emptyMessage`) |
| `data-display/progress-bar` | Barra de progresso com rótulo e valor (`value`, `max`, `color`, `size`) |
| `feedback/toast` | `ToastProvider` + `useToast()`: fila de mensagens curtas |
| `feedback/error-state` | Bloco de erro no lugar de um conteúdo que não carregou (`message`, `onRetry`) |
| `filters/chip-group` | Seleção múltipla em pílulas, controlada |
| `filters/filter-menu` | Filtro de seleção múltipla num menu, com contador |
| `filters/filter-chip` | Filtro ativo, com botão de remover |
| `filters/period-stepper` | Navegação entre períodos (anterior · rótulo · próximo) |
| `filters/filter-bar` | Barra de filtros: controles numa linha e os ativos abaixo |
| `icons/*` | Ícones SVG que usam `currentColor` |
| `forms/form-section` | Grupo de campos com título; `collapsible` vira um bloco que abre e fecha, para campos opcionais |
| `inputs/text-field` | Campo de texto com label, hint e erro; `suggestions` sugere valores sem prender o texto |
| `inputs/search-field` | Busca com ícone e botão de limpar |
| `inputs/date-field` | Campo de data; trafega ISO, exibe no formato do locale |
| `inputs/currency-field` | Campo monetário; devolve número (`currency`, `locale`) |
| `inputs/select` | Select com opções, placeholder e erro |
| `inputs/textarea` | Texto longo |
| `inputs/checkbox` · `inputs/switch` | Marcação e alternância |
| `inputs/segmented-control` | Escolha única entre poucas opções (rádios no `join`) |
| `inputs/file-input` | Seleção de arquivos com a lista do que foi escolhido; cada item pode ter link, envio em andamento ou erro (`files`, `onAdd`, `onRemove`) |
| `inputs/field-message` | Linha de ajuda ou erro abaixo de um campo |
| `layout/sidebar` | Navegação lateral do módulo |
| `layout/page-header` | Título e subtítulo da tela |
| `layout/action-bar` | Linha de ação abaixo do cabeçalho |
| `lists/list` · `lists/list-row` | Lista com ícone, título, metadados, valor e ações; `onClick` torna a linha clicável sem afetar as ações; `opensDialog` anuncia que ela abre um diálogo |
| `modals/modal` | Modal sobre o `<dialog>` nativo; `size="lg"` para formulários longos |
| `modals/confirm-dialog` | Confirmação, com motivo opcional (`requireReason`) |
| `tables/data-table` | Tabela com colunas configuráveis, ordenação, carregando e vazio |
| `toggles/theme-toggle` | Alterna entre os temas `dark` e `light` (controlado) |

#### A vitrine: `/componentes`

`pages/componentes` é a vitrine de todos os componentes compartilhados, cada um em suas
variações: cores, tamanhos, estados de erro, desabilitado e carregando. Para abrir:

```bash
npm run dev   # e acesse http://localhost:5173/componentes
```

A página tem um seletor de módulo (`primary` = Projetos, `secondary` = Financeiro) e o
alternador de tema, para conferir qualquer componente nos dois esquemas de cor sem sair dali.

**Todo componente novo precisa aparecer na vitrine**, com os estados que ele suporta. É o
critério de aceite das issues de componente, e é como o grupo revisa sem precisar abrir a
tela que usa o componente.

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
