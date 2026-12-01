/**
 * Cliente HTTP compartilhado: o único lugar que conhece a URL base, os headers
 * padrão e o tratamento de erro. Os services de `api/services` só chamam `api.*`.
 *
 * Em produção, o navegador chama cada serviço direto, na URL que o CI grava em `config.js`
 * (veja `public/config.js`). Sem a URL do serviço, a base é `/api`: em desenvolvimento o Vite
 * encaminha `/api/<serviço>` para os serviços (veja `vite.config.ts`). Para trocar essa base,
 * defina `VITE_API_URL`.
 *
 * Com sessão aberta (`sessao.ts`), toda requisição leva o access token. Se o servidor
 * responder 401, o cliente troca o refresh token por um access token novo e repete a
 * requisição uma vez; se a troca for recusada, ou se o token novo também levar 401, a
 * sessão é encerrada.
 */
import { encerrarSessao, gravarSessao, lerSessao } from './sessao.ts'

const URL_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')

/** Primeiro segmento do caminho → variável de `config.js` e prefixo das rotas no serviço (como no `vite.config.ts`). */
const SERVICOS = {
  auth: { variavel: 'AUTH_API_URL', prefixo: '/api/v1' },
  financeiro: { variavel: 'FINANCEIRO_API_URL', prefixo: '/api/v1' },
  gestao: { variavel: 'GESTAO_API_URL', prefixo: '' },
} as const

/** `/auth/login` → `<AUTH_API_URL>/api/v1/login`; sem a URL do serviço, `<URL_BASE>/auth/login`. */
function urlDoCaminho(caminho: string): string {
  const [, servico = '', resto = ''] = /^\/([^/]+)(.*)$/.exec(caminho) ?? []
  // hasOwn: `/constructor` não pode casar com o protótipo de SERVICOS.
  const rota = Object.hasOwn(SERVICOS, servico) ? SERVICOS[servico as keyof typeof SERVICOS] : undefined
  const base = rota && globalThis.__MDCA_CONFIG__?.[rota.variavel]?.replace(/\/+$/, '')

  return base ? `${base}${rota.prefixo}${resto}` : `${URL_BASE}${caminho}`
}

const MENSAGEM_PADRAO = 'Algo deu errado. Tente de novo.'
const MENSAGEM_SEM_CONEXAO = 'Não foi possível falar com o servidor.'

/** Erro de uma chamada à API. `status` 0 significa que a requisição nem chegou ao servidor. */
export class ApiError extends Error {
  readonly status: number
  /** Corpo da resposta de erro, quando o servidor mandou um. */
  readonly corpo: unknown

  constructor(status: number, mensagem: string, corpo?: unknown) {
    super(mensagem)
    this.name = 'ApiError'
    this.status = status
    this.corpo = corpo
  }
}

/** Texto para mostrar ao usuário a partir de qualquer erro de chamada. */
export function mensagemDeErro(erro: unknown, padrao = MENSAGEM_PADRAO): string {
  return erro instanceof ApiError ? erro.message : padrao
}

type ValorDeQuery = string | number | boolean | null | undefined | readonly (string | number)[]

export type Query = Record<string, ValorDeQuery>

export type OpcoesDeRequisicao = {
  /** Vira query string: vazios ficam de fora e listas vão separadas por vírgula. */
  query?: Query
  signal?: AbortSignal
}

export type OpcoesDeDownload = OpcoesDeRequisicao & {
  metodo?: 'GET' | 'POST'
  corpo?: unknown
}

export type ArquivoBaixado = {
  blob: Blob
  /** Nome sugerido pelo servidor (`Content-Disposition`), se houver. */
  nome?: string
}

/**
 * URL completa de um caminho da API, para quem faz a requisição sozinho (ex.: o widget de
 * captcha, que busca o desafio por conta própria). O resto usa `api.*`.
 */
export function urlDaApi(caminho: string, query?: Query): string {
  return montarUrl(caminho, query)
}

function montarUrl(caminho: string, query?: Query): string {
  const parametros = new URLSearchParams()

  for (const [chave, valor] of Object.entries(query ?? {})) {
    if (valor === undefined || valor === null || valor === '') continue
    if (Array.isArray(valor)) {
      if (valor.length > 0) parametros.set(chave, valor.join(','))
      continue
    }
    parametros.set(chave, String(valor))
  }

  const texto = parametros.toString()

  return `${urlDoCaminho(caminho)}${texto ? `?${texto}` : ''}`
}

/** O backend responde erro como `{ "error": "mensagem" }`. */
async function paraApiError(resposta: Response): Promise<ApiError> {
  const texto = await resposta.text().catch(() => '')
  let corpo: unknown = texto

  try {
    corpo = texto ? JSON.parse(texto) : undefined
  } catch {
    // Resposta de erro que não é JSON (ex.: página de erro de um proxy).
  }

  const mensagem =
    // `{ "error": "" }` não diz nada: vale a mensagem padrão.
    (typeof corpo === 'object' && corpo !== null && 'error' in corpo && typeof corpo.error === 'string'
      ? corpo.error.trim()
      : '') || MENSAGEM_PADRAO

  return new ApiError(resposta.status, mensagem, corpo)
}

type Requisicao = OpcoesDeRequisicao & {
  metodo: string
  /** Objeto vira JSON; `FormData` vai como multipart (o navegador define o Content-Type). */
  corpo?: unknown
}

/**
 * Rotas que não renovam a sessão num 401: nelas o 401 é a própria resposta (senha ou refresh token
 * recusados), ou a rota é pública e nada tem a ver com a sessão (recuperação de senha). Entrada que
 * termina em `/` vale para tudo abaixo dela.
 */
const SEM_RENOVACAO = ['/auth/login', '/auth/refresh', '/auth/password-reset/']

function renovaNo401(caminho: string): boolean {
  return !SEM_RENOVACAO.some((rota) => (rota.endsWith('/') ? caminho.startsWith(rota) : caminho === rota))
}

let renovacaoEmCurso: Promise<boolean> | null = null

/**
 * POST /auth/refresh — troca o refresh token por um access token novo.
 * Devolve `false` quando o servidor recusa o refresh token (a sessão acabou).
 */
async function trocarRefreshToken(): Promise<boolean> {
  const sessao = lerSessao()
  if (!sessao) return false

  let resposta: Response
  try {
    resposta = await fetch(montarUrl('/auth/refresh'), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: sessao.refreshToken }),
    })
  } catch {
    throw new ApiError(0, MENSAGEM_SEM_CONEXAO)
  }

  if (resposta.status === 400 || resposta.status === 401) return false
  if (!resposta.ok) throw await paraApiError(resposta)

  const corpo = (await resposta.json()) as { access_token: string }
  // Se alguém saiu ou entrou de novo enquanto a troca corria, a sessão atual é a que vale.
  if (lerSessao()?.refreshToken === sessao.refreshToken) {
    gravarSessao({ ...sessao, accessToken: corpo.access_token })
  }

  return true
}

/** Várias requisições podem levar 401 juntas: todas esperam a mesma troca. */
function renovarSessao(): Promise<boolean> {
  renovacaoEmCurso ??= trocarRefreshToken().finally(() => {
    renovacaoEmCurso = null
  })

  return renovacaoEmCurso
}

async function enviar(caminho: string, { metodo, query, signal, corpo }: Requisicao): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  let body: BodyInit | undefined

  if (corpo instanceof FormData) {
    body = corpo
  } else if (corpo !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(corpo)
  }

  const sessao = lerSessao()
  if (sessao) headers.Authorization = `Bearer ${sessao.accessToken}`

  try {
    return await fetch(montarUrl(caminho, query), { method: metodo, headers, body, signal })
  } catch (erro) {
    // Cancelamento não é falha: quem cancelou (ex.: o TanStack Query) trata.
    if (erro instanceof DOMException && erro.name === 'AbortError') throw erro
    throw new ApiError(0, MENSAGEM_SEM_CONEXAO)
  }
}

async function requisitar(caminho: string, requisicao: Requisicao): Promise<Response> {
  let resposta = await enviar(caminho, requisicao)
  // Só a sessão que levou o 401 pode ser encerrada: se alguém saiu ou entrou de novo enquanto
  // a renovação ou a repetição corria, a sessão atual é a que vale (como em `trocarRefreshToken`).
  const refreshToken = lerSessao()?.refreshToken

  if (resposta.status === 401 && lerSessao() && renovaNo401(caminho)) {
    if (await renovarSessao()) {
      const tokenRenovado = lerSessao()?.accessToken
      resposta = await enviar(caminho, requisicao)
      // Nem o token recém-renovado foi aceito: a sessão não vale mais.
      if (resposta.status === 401 && tokenRenovado && lerSessao()?.accessToken === tokenRenovado) {
        encerrarSessao()
      }
    } else if (lerSessao()?.refreshToken === refreshToken) {
      encerrarSessao()
    }
  }

  if (!resposta.ok) throw await paraApiError(resposta)

  return resposta
}

async function comoJson<Resposta>(resposta: Response): Promise<Resposta> {
  if (resposta.status === 204) return undefined as Resposta

  const texto = await resposta.text()

  return (texto ? JSON.parse(texto) : undefined) as Resposta
}

function nomeDoArquivo(resposta: Response): string | undefined {
  const disposicao = resposta.headers.get('Content-Disposition') ?? ''
  const nome = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposicao)?.[1]

  return nome ? decodeURIComponent(nome) : undefined
}

export const api = {
  async get<Resposta>(caminho: string, opcoes: OpcoesDeRequisicao = {}): Promise<Resposta> {
    return comoJson<Resposta>(await requisitar(caminho, { ...opcoes, metodo: 'GET' }))
  },

  async post<Resposta>(caminho: string, corpo?: unknown, opcoes: OpcoesDeRequisicao = {}): Promise<Resposta> {
    return comoJson<Resposta>(await requisitar(caminho, { ...opcoes, metodo: 'POST', corpo }))
  },

  async put<Resposta>(caminho: string, corpo?: unknown, opcoes: OpcoesDeRequisicao = {}): Promise<Resposta> {
    return comoJson<Resposta>(await requisitar(caminho, { ...opcoes, metodo: 'PUT', corpo }))
  },

  async patch<Resposta>(caminho: string, corpo?: unknown, opcoes: OpcoesDeRequisicao = {}): Promise<Resposta> {
    return comoJson<Resposta>(await requisitar(caminho, { ...opcoes, metodo: 'PATCH', corpo }))
  },

  async delete<Resposta = void>(caminho: string, opcoes: OpcoesDeRequisicao = {}): Promise<Resposta> {
    return comoJson<Resposta>(await requisitar(caminho, { ...opcoes, metodo: 'DELETE' }))
  },

  /** Upload em `multipart/form-data`. */
  async enviarArquivo<Resposta>(
    caminho: string,
    formulario: FormData,
    opcoes: OpcoesDeRequisicao = {},
  ): Promise<Resposta> {
    return comoJson<Resposta>(await requisitar(caminho, { ...opcoes, metodo: 'POST', corpo: formulario }))
  },

  /**
   * Baixa uma resposta que não é JSON (ex.: um `.ics` ou um relatório). Por padrão
   * é um `GET`; com `metodo: 'POST'`, o `corpo` vai como JSON (ex.: os filtros do relatório).
   */
  async baixar(caminho: string, opcoes: OpcoesDeDownload = {}): Promise<ArquivoBaixado> {
    const { metodo = 'GET', corpo, ...resto } = opcoes
    const resposta = await requisitar(caminho, { ...resto, metodo, corpo })

    return { blob: await resposta.blob(), nome: nomeDoArquivo(resposta) }
  },
}
