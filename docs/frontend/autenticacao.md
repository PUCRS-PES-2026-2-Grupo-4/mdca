# Autenticação no front-end

Guia para implementar login, proteção de rotas, header `Authorization` e renovação de token em
`services/frontend`. 

---

## 1. Como funciona

```mermaid
sequenceDiagram
    participant U as Front-end (navegador)
    participant A as auth-service

    U->>A: POST /api/v1/login { email, password }
    A-->>U: { access_token, refresh_token }
    Note over U: salva os dois no localStorage

    U->>A: GET /api/v1/me (Authorization: Bearer access_token)
    A-->>U: dados do usuário

    Note over U: access_token expirou (15 min)
    U->>A: resposta 401
    U->>A: POST /api/v1/refresh { refresh_token }
    A-->>U: { access_token novo }
    Note over U: salva e repete a chamada original

    U->>A: POST /api/v1/logout { refresh_token }
    A-->>U: { message }
    Note over U: apaga os tokens e vai para /login
```

### Regras dos tokens

| Token | Duração | Onde é usado |
| --- | --- | --- |
| `access_token` | 15 min (`ACCESS_TOKEN_EXPIRES=900`) | Header `Authorization: Bearer <token>` em **todas** as chamadas autenticadas |
| `refresh_token` | 24 h (`REFRESH_TOKEN_EXPIRES=86400`) | **Só** no corpo de `POST /refresh` e `POST /logout`. Nunca em header, nunca em URL |

Os dois são JWT (HS256). O payload contém apenas:

```jsonc
{
  "sub": "42",        // id do usuário (string)
  "type": "access",   // "access" ou "refresh"
  "iat": 1760000000,
  "exp": 1760000900
}
```

**Não tem nome, e-mail nem roles no JWT.** Para isso, chame `GET /auth/me` (seção 2).

### Onde guardar

`localStorage`, duas chaves fixas:

| Chave | Conteúdo |
| --- | --- |
| `access_token` | JWT enviado no header de todas as chamadas |
| `refresh_token` | JWT usado só em `/refresh` e `/logout` |

---

## 2. Endpoints do auth-service

Base do backend: `http://localhost:8082/api/v1` (porta `AUTH_SERVICE_PORT`, default `8082`).
Swagger: `http://localhost:8082/swagger/index.html`.

Todo erro vem no formato `{ "error": "mensagem" }`. O cliente HTTP já converte isso em
`ApiError` (com `status`), então use `mensagemDeErro(erro)` para mostrar na tela.

| Rota | Método | Corpo | Sucesso | Erros |
| --- | --- | --- | --- | --- |
| `/login` | POST | `{ email, password }` | 200 `{ access_token, refresh_token }` | 400 corpo inválido, 401 `"Credenciais inválidas."`, 401 `"Usuário inativo ou bloqueado."` |
| `/refresh` | POST | `{ refresh_token }` | 200 `{ access_token }` | 400, 401 refresh inválido/expirado, 401 `"Usuário inativo ou bloqueado."` (revoga o refresh) |
| `/logout` | POST | `{ refresh_token }` | 200 `{ message }` | 400, 401 |
| `/register` | POST | `{ username, email, password, role? }` (só `admin`) | 201 `{ message, user }`, sem tokens | 400 (senha de 6 a 72 bytes), 401, 403, 409 e-mail/usuário já existe |
| `/me` | GET | — (header `Authorization: Bearer`) | 200 `{ id, username, email, roles: string[], status, created_at, updated_at }` | 401 token ausente/inválido/expirado |
| `/users` | GET | query `limit`, `offset` | 200 `{ users, total, limit, offset }` | 401, 403 (só `admin`) |
| `/users/{id}/status` | PATCH | `{ status }` | 200 `{ message, user }` | 400 (inclui o admin desativar a própria conta), 401, 403 (só `admin`), 404 |
| `/users/{id}/password` | PATCH | `{ password }` | 200 `{ message, user }` | 400 (senha de 6 a 72 bytes), 401, 403 (só `admin`), 404 |

Roles são strings: `finance`, `management`, `admin` (vêm de `/me`, não do JWT).

Só usuário com `status` `active` entra e renova a sessão. Para `inactive` ou `banned`, o login
responde 401 `"Usuário inativo ou bloqueado."` (só com a senha certa; com a errada continua
`"Credenciais inválidas."`) e o refresh responde o mesmo 401 e revoga o refresh token. Assim, quem
é desativado com a sessão aberta sai no próximo refresh (até 15 min, a validade do access). O
`/me` continua respondendo 200 com o `status`. A tela de login troca esse 401 por "Seu usuário
está inativo ou bloqueado. Procure um administrador." e mostra "Credenciais inválidas." nos
demais 400/401 (`src/pages/login/mensagem-de-falha.ts`).

Recuperação de senha (`/password-reset/*`) e configurações de SMTP (`/settings/smtp`): veja a
seção 8.

---

## 3. Configuração do proxy (obrigatória em dev)

Em dev, assim como nos outros serviços, o navegador fala só com o Vite, que repassa a chamada.
Em produção, o navegador chama o serviço direto, na URL de `config.js` (`INSTALL.md`, etapa 3.5). Adicione em `services/frontend/vite.config.ts`,
seguindo o padrão de `/api/financeiro`:

```ts
const auth = env.AUTH_API_URL ?? 'http://localhost:8082'

// dentro de server.proxy:
'/api/auth': {
  target: auth,
  changeOrigin: true,
  rewrite: (path) => path.replace(/^\/api\/auth/, '/api/v1'),
},
```

Com isso, `api.post('/auth/login', ...)` no front vira `POST http://localhost:8082/api/v1/login`.

---

## 4. Passo a passo

Instale a dependência usada para ler o payload do JWT:

```bash
npm i jwt-decode
```

### 4.1 Guardar e ler tokens — `src/api/services/auth/tokens.ts`

```ts
export const CHAVE_ACCESS = 'access_token'
export const CHAVE_REFRESH = 'refresh_token'

/** Salva os tokens e avisa a app inteira (hook useAuth escuta esse evento). */
export function salvarTokens(access: string, refresh: string) {
  localStorage.setItem(CHAVE_ACCESS, access)
  localStorage.setItem(CHAVE_REFRESH, refresh)
  window.dispatchEvent(new Event('auth-token-updated'))
}

export function salvarAccessToken(access: string) {
  localStorage.setItem(CHAVE_ACCESS, access)
  window.dispatchEvent(new Event('auth-token-updated'))
}

export function lerAccessToken(): string | null {
  return localStorage.getItem(CHAVE_ACCESS)
}

export function lerRefreshToken(): string | null {
  return localStorage.getItem(CHAVE_REFRESH)
}

export function limparTokens() {
  localStorage.removeItem(CHAVE_ACCESS)
  localStorage.removeItem(CHAVE_REFRESH)
  window.dispatchEvent(new Event('auth-token-updated'))
}

/** Desloga de verdade: limpa o storage e manda para /login. */
export function sairDoSistema() {
  limparTokens()
  if (window.location.pathname !== '/login') window.location.href = '/login'
}
```

### 4.2 Login — `src/api/services/auth/entrar.ts`

```ts
import { api } from '../../client'
import { salvarTokens } from './tokens'

type LoginDto = { access_token: string; refresh_token: string }

export async function entrar(email: string, senha: string): Promise<void> {
  const dto = await api.post<LoginDto>('/auth/login', { email, password: senha })
  salvarTokens(dto.access_token, dto.refresh_token)
}
```

Na página de login (`src/pages/login/index.tsx`), troque a navegação direta pela chamada:

```tsx
import { entrar } from '../../api/services/auth/entrar'
import { ApiError, mensagemDeErro } from '../../api/client'

async function handleSubmit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()

  if (!email || !senha) {
    setErro('Preencha e-mail e senha.')
    return
  }

  try {
    await entrar(email, senha)
    navigate({ to: modulo === 'gestao' ? '/gestao/visao-geral' : '/financeiro/visao-geral' })
  } catch (erro) {
    setErro(erro instanceof ApiError ? erro.message : mensagemDeErro(erro))
  }
}
```

401 no login = e-mail/senha errados (`"Credenciais inválidas."`) ou, com a senha certa, usuário
inativo/banido (`"Usuário inativo ou bloqueado."`). A tela atual traduz os dois com
`mensagemDeFalhaNoLogin` (`src/pages/login/mensagem-de-falha.ts`; veja a seção 6).

### 4.3 Renovar o access token — `src/api/services/auth/renovar.ts`

Atenção: esta função usa `fetch` direto, **não** o `api` do cliente HTTP. Se ela usasse o
cliente, o tratamento de 401 do cliente chamaria a renovação, que chamaria o cliente, em loop.

```ts
import { CHAVE_REFRESH, salvarAccessToken } from './tokens'

const URL_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')

/** Evita que três chamadas em paralelo disparem três refresh ao mesmo tempo. */
let renovando: Promise<string | null> | null = null

export function renovarAccessToken(): Promise<string | null> {
  renovando ??= (async () => {
    try {
      const refresh = localStorage.getItem(CHAVE_REFRESH)
      if (!refresh) return null

      const resposta = await fetch(`${URL_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refresh_token: refresh }),
      })
      if (!resposta.ok) return null

      const dados = (await resposta.json()) as { access_token: string }
      salvarAccessToken(dados.access_token)
      return dados.access_token
    } catch {
      return null
    } finally {
      renovando = null
    }
  })()

  return renovando
}
```

### 4.4 Header `Authorization` + tratamento de 401 — `src/api/client/index.ts`

Duas mudanças no meio `requisitar()`: anexar o header e, em caso de 401, renovar uma vez e
repetir a chamada.

```ts
import { lerAccessToken, sairDoSistema } from '../services/auth/tokens'
import { renovarAccessToken } from '../services/auth/renovar'

async function requisitar(caminho: string, { metodo, query, signal, corpo }: Requisicao): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  let body: BodyInit | undefined

  if (corpo instanceof FormData) {
    body = corpo
  } else if (corpo !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(corpo)
  }

  // Login, refresh e logout mandam o token no corpo, não no header.
  const autenticado = !caminho.startsWith('/auth/')
  if (autenticado) {
    const token = lerAccessToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }

  let resposta: Response
  try {
    resposta = await fetch(montarUrl(caminho, query), { method: metodo, headers, body, signal })
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'AbortError') throw erro
    throw new ApiError(0, MENSAGEM_SEM_CONEXAO)
  }

  // Access expirou: renova uma vez e repete a chamada original.
  if (resposta.status === 401 && autenticado) {
    const novo = await renovarAccessToken()

    if (novo) {
      headers.Authorization = `Bearer ${novo}`
      resposta = await fetch(montarUrl(caminho, query), { method: metodo, headers, body, signal })
    }

    if (resposta.status === 401) sairDoSistema() // refresh também caiu → volta pro login
  }

  if (!resposta.ok) throw await paraApiError(resposta)

  return resposta
}
```

Com isso, nenhuma página precisa se preocupar com expiração: ou a chamada passa, ou o usuário
volta para `/login`.

### 4.5 `AuthProvider` (montagem da app) — `src/providers/AuthProvider.tsx`

Roda uma vez quando a app abre. Se já existir um access válido,
não faz nada; se não existir, tenta renovar; se não der, limpa e manda para `/login`.

```tsx
import { useEffect } from 'react'
import { jwtDecode } from 'jwt-decode'
import { renovarAccessToken } from '../api/services/auth/renovar'
import { CHAVE_ACCESS, limparTokens } from '../api/services/auth/tokens'

function accessValido(token: string): boolean {
  try {
    const { exp } = jwtDecode<{ exp?: number }>(token)
    return exp ? exp * 1000 > Date.now() : false
  } catch {
    return false
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const token = localStorage.getItem(CHAVE_ACCESS)

    if (token && accessValido(token)) return

    // Sem access válido: tenta renovar com o refresh antes de deslogar.
    renovarAccessToken().then((novo) => {
      if (!novo) {
        limparTokens()
        if (window.location.pathname !== '/login') window.location.href = '/login'
      }
    })
  }, [])

  return <>{children}</>
}
```

Monte por fora do `RouterProvider` em `src/app.tsx`:

```tsx
<QueryClientProvider client={queryClient}>
  <ToastProvider>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </ToastProvider>
</QueryClientProvider>
```

### 4.6 Hook `useAuth` — `src/hooks/useAuth.ts`

```ts
import { useEffect, useState } from 'react'
import { jwtDecode } from 'jwt-decode'
import { CHAVE_ACCESS, limparTokens } from '../api/services/auth/tokens'

export type AuthState = {
  token: string | null
  /** Id do usuário (claim `sub`), como número. */
  userId: number | null
  isAuthenticated: boolean
}

function lerEstado(): AuthState {
  const token = localStorage.getItem(CHAVE_ACCESS)

  if (!token) return { token: null, userId: null, isAuthenticated: false }

  try {
    const { sub } = jwtDecode<{ sub?: string }>(token)
    return { token, userId: sub ? Number(sub) : null, isAuthenticated: true }
  } catch {
    limparTokens()
    return { token: null, userId: null, isAuthenticated: false }
  }
}

export function useAuth(): AuthState {
  const [estado, setEstado] = useState(lerEstado)

  useEffect(() => {
    const atualizar = () => setEstado(lerEstado())

    // "storage": outra aba mudou o token. "auth-token-updated": esta aba mudou.
    window.addEventListener('storage', atualizar)
    window.addEventListener('auth-token-updated', atualizar)

    return () => {
      window.removeEventListener('storage', atualizar)
      window.removeEventListener('auth-token-updated', atualizar)
    }
  }, [])

  return estado
}
```

Uso numa página:

```tsx
const { token, userId, isAuthenticated } = useAuth()
```

`isAuthenticated` significa "existe token no storage". Expiração é papel do `AuthProvider`
(seção 4.5) e do tratamento de 401 (seção 4.4). Para e-mail e roles, crie
`api/services/auth/obter-me.ts` com `api.get('/auth/me')` e guarde no TanStack Query.

### 4.7 Proteger rotas — `beforeLoad`

Coloque no layout de cada módulo em `src/pages/<modulo>/route.tsx`. Assim todas as telas
filhas ficam cobertas.

```tsx
import { createRoute, redirect } from '@tanstack/react-router'
import { lerAccessToken } from '../../api/services/auth/tokens'

const financeiroLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'financeiro',
  beforeLoad: () => {
    if (!lerAccessToken()) throw redirect({ to: '/login' })
  },
  component: FinanceiroLayout,
})
```

Para restringir por role (ex.: tela só para `admin`), chame `/me` no `beforeLoad` ou no
carregamento da página e redirecione/oculte o item de menu conforme `roles`.

### 4.8 Logout

```ts
import { api } from '../../client'
import { lerRefreshToken, limparTokens } from './tokens'

export async function sair(): Promise<void> {
  const refresh = lerRefreshToken()

  limparTokens() // limpa primeiro: mesmo se a chamada falhar, o usuário sai do front

  if (refresh) {
    try {
      await api.post('/auth/logout', { refresh_token: refresh })
    } catch {
      // Refresh já inválido no servidor; nada a fazer.
    }
  }
}
```

No botão "Sair": `await sair(); navigate({ to: '/login' })`.

---

## 5. Mapa de arquivos

| Arquivo | Ação |
| --- | --- |
| `vite.config.ts` | **Alterar**: proxy `/api/auth` → `:8082/api/v1` |
| `src/api/services/auth/tokens.ts` | **Criar**: salvar/ler/limpar tokens (seção 4.1) |
| `src/api/services/auth/entrar.ts` | **Criar**: login (seção 4.2) |
| `src/api/services/auth/renovar.ts` | **Criar**: refresh (seção 4.3) |
| `src/api/services/auth/sair.ts` | **Criar**: logout (seção 4.8) |
| `src/api/services/auth/obter-me.ts` | **Criar**: `GET /auth/me` para perfil, e-mail e roles |
| `src/api/client/index.ts` | **Alterar**: header `Bearer` + 401 → refresh → retry (seção 4.4) |
| `src/providers/AuthProvider.tsx` | **Criar**: checagem na abertura da app (seção 4.5) |
| `src/app.tsx` | **Alterar**: montar `<AuthProvider>` (seção 4.5) |
| `src/hooks/useAuth.ts` | **Criar**: hook de estado (seção 4.6) |
| `src/pages/login/index.tsx` | **Alterar**: chamar `entrar()` (seção 4.2) |
| `src/pages/financeiro/route.tsx`, `src/pages/gestao/route.tsx` | **Alterar**: `beforeLoad` (seção 4.7) |

---

## 6. Erros e o que fazer

| Status | Quando | O que fazer |
| --- | --- | --- |
| 400 | Corpo malformado | Bug do front. Em dev, olhe a resposta no console do Vite. |
| 401 | Credenciais erradas no login | Mostre "Credenciais inválidas." no formulário (também para 400). |
| 401 | Usuário inativo/banido no login (`"Usuário inativo ou bloqueado."`, só com a senha certa) | Mostre "Seu usuário está inativo ou bloqueado. Procure um administrador." (`mensagemDeFalhaNoLogin`). |
| 401 | Usuário desativado/banido no refresh | O refresh falha e o cliente encerra a sessão (seção 4.4). |
| 401 | Token expirado em outra rota | O cliente renova e repete sozinho (seção 4.4). Se falhar, o usuário cai em `/login`. |
| 403 | Role insuficiente | Use `/me` para esconder o item de menu antes. Mostre mensagem de "acesso negado". |
| 409 | E-mail/usuário já existe (register) | Mostre `erro.message`. |
| 500 | Erro do servidor | `mensagemDeErro(erro)` mostra o padrão "Algo deu errado. Tente de novo." |
| 0 | Sem rede | `ApiError(0, "Não foi possível falar com o servidor.")`. O TanStack Query tenta de novo. |

---

## 7. Regras rápidas

- `access_token` **só** no header `Authorization: Bearer`. `refresh_token` **só** no corpo de
  `/refresh` e `/logout`.
- Nunca mande token em query string (`?token=...`) e nunca escreva token em `console.log`.
- Nunca use o `api` do cliente dentro de `renovar.ts` (loop de 401).
- Só pode existir **uma** renovação em andamento por vez (a variável `renovando`).
- Não guarde senha em lugar nenhum, nem no `localStorage`.
- O access vale 15 min. Não faça timer para trocar: o fluxo 401 → refresh → retry cobre isso.

---

## 8. Recuperação de senha por e-mail

Fluxo em três passos, todos **sem** `Authorization`. Nenhuma dessas rotas responde 401: erro de
código/token é sempre 400.

```mermaid
sequenceDiagram
    participant U as Front-end
    participant A as auth-service

    U->>A: GET /password-reset/challenge
    A-->>U: desafio ALTCHA (prova de trabalho)
    U->>A: POST /password-reset/request { email, altcha }
    A-->>U: 202 { message, retry_after_seconds }
    Note over A: e-mail com código de 6 dígitos (vale 10 min)
    U->>A: POST /password-reset/verify { email, code }
    A-->>U: 200 { reset_token, expires_in: 600 }
    U->>A: POST /password-reset/confirm { reset_token, password }
    A-->>U: 200 { message } (refresh tokens revogados)
```

| Rota | Método | Corpo | Sucesso | Erros |
| --- | --- | --- | --- | --- |
| `/password-reset/challenge` | GET | — | 200 `{ algorithm, challenge, maxnumber, salt, signature }` (`Cache-Control: no-store`) | — |
| `/password-reset/request` | POST | `{ email, altcha }` | 202 `{ message, retry_after_seconds }` | 400 e-mail inválido / `"Captcha inválido ou expirado."`, 429 `{ error, retry_after_seconds }` + header `Retry-After` |
| `/password-reset/verify` | POST | `{ email, code }` | 200 `{ reset_token, expires_in }` | 400 `"Código inválido ou expirado."` |
| `/password-reset/confirm` | POST | `{ reset_token, password }` | 200 `{ message: "Senha redefinida com sucesso." }` | 400 senha com menos de 6 caracteres ou mais de 72 bytes / token inválido, expirado ou já usado |

Regras:

- **Captcha**: use o widget [ALTCHA](https://altcha.org) com `challengeurl` apontando para
  `/password-reset/challenge`; ele resolve o desafio e entrega o payload em base64, que vai no
  campo `altcha`. O desafio vale 5 minutos e só pode ser usado uma vez: peça outro a cada envio.
- **Resposta neutra**: `request` responde igual (202) para e-mail cadastrado ou não. Só usuários
  com status `active` recebem o código.
- **Limite de reenvio** (por e-mail): depois do 1º, 2º, 3º, 4º e 5º+ envio, o próximo só é
  aceito após 1, 5, 15, 30 e 60 minutos. A contagem zera 24 h depois do último envio. Use
  `retry_after_seconds` (no 202 e no 429) para mostrar a contagem regressiva do botão "Reenviar".
- **Código**: 6 dígitos, vale 10 minutos, uso único. Cinco tentativas erradas invalidam o código
  (peça outro). Um novo envio substitui o código anterior.
- **`reset_token`**: guarde só em memória (estado da página), nunca no `localStorage`. Vale
  10 minutos e só pode ser usado uma vez. Não serve como `access_token`.
- Depois do `confirm`, o refresh token do usuário é revogado (nenhum `/refresh` funciona mais) e
  só a nova senha faz login: mande-o para `/login`. Os `access_token` já emitidos **não** são
  revogados: continuam válidos até expirar naturalmente, no máximo `ACCESS_TOKEN_EXPIRES`
  (15 min por padrão) depois de emitidos.

### Configurações de SMTP (só `admin`)

O e-mail sai pelo servidor SMTP cadastrado por um admin. Rotas **com** `Authorization: Bearer`
(401 sem token válido, 403 sem role `admin`):

| Rota | Método | Corpo | Sucesso | Erros |
| --- | --- | --- | --- | --- |
| `/settings/smtp` | GET | — | 200 `{ configured, host, port, security, username, from_email, from_name, password_set, updated_at }` | 401, 403 |
| `/settings/smtp` | PUT | `{ host, port, security, username, password, from_email, from_name }` | 200 (mesmo formato do GET) | 400 validação, 401, 403 |
| `/settings/smtp/test` | POST | — | 200 `{ message }` (e-mail de teste para o próprio admin) | 400 SMTP não configurado, 401, 403, 502 `"Falha ao enviar e-mail: ..."` |

- `security`: `starttls` (porta 587), `tls` (SSL implícito, porta 465) ou `none` (sem
  criptografia, só para servidores de teste).
- A senha **nunca** volta nas respostas; `password_set` indica se existe uma salva. No PUT, senha
  vazia mantém a atual.
- Em desenvolvimento, `MAIL_DRIVER=log` (no `docker-compose`) imprime os e-mails no log do
  `auth-service` em vez de enviá-los, mesmo sem SMTP configurado:
  `docker compose logs -f auth-service`.
