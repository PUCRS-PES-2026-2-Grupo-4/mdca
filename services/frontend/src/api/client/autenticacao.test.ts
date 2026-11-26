import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { servidor } from '../../mocks/node.ts'
import { api } from './index.ts'
import { aoEncerrarSessao, gravarSessao, lerSessao } from './sessao.ts'

const BASE = 'http://localhost/api'

/** Rota protegida de teste: só aceita o access token `novo`. */
function protegida() {
  const recebidos: (string | null)[] = []
  servidor.use(
    http.get(`${BASE}/teste/protegida`, ({ request }) => {
      const cabecalho = request.headers.get('Authorization')
      recebidos.push(cabecalho)

      return cabecalho === 'Bearer novo'
        ? HttpResponse.json({ ok: true })
        : HttpResponse.json({ error: 'Token expirado.' }, { status: 401 })
    }),
  )

  return recebidos
}

/** Auth-service de teste: o refresh token `r` vale e devolve o access token `novo`. */
function renovacao() {
  const chamadas: unknown[] = []
  servidor.use(
    http.post(`${BASE}/auth/refresh`, async ({ request }) => {
      const corpo = (await request.json()) as { refresh_token: string }
      chamadas.push(corpo)

      return corpo.refresh_token === 'r'
        ? HttpResponse.json({ access_token: 'novo' })
        : HttpResponse.json({ error: 'Token de refresh inválido.' }, { status: 401 })
    }),
  )

  return chamadas
}

describe('cliente HTTP com sessão', () => {
  it('sem sessão, não manda Authorization', async () => {
    const recebidos = protegida()

    await expect(api.get('/teste/protegida')).rejects.toMatchObject({ status: 401 })
    expect(recebidos).toEqual([null])
  })

  it('com sessão, manda o access token', async () => {
    const recebidos = protegida()
    gravarSessao({ accessToken: 'novo', refreshToken: 'r' })

    await expect(api.get('/teste/protegida')).resolves.toEqual({ ok: true })
    expect(recebidos).toEqual(['Bearer novo'])
  })

  it('no 401, renova o access token e repete a requisição', async () => {
    const recebidos = protegida()
    const chamadas = renovacao()
    gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

    await expect(api.get('/teste/protegida')).resolves.toEqual({ ok: true })

    expect(recebidos).toEqual(['Bearer vencido', 'Bearer novo'])
    expect(chamadas).toEqual([{ refresh_token: 'r' }])
    expect(lerSessao()).toEqual({ accessToken: 'novo', refreshToken: 'r' })
  })

  it('várias requisições com 401 ao mesmo tempo fazem uma renovação só', async () => {
    protegida()
    const chamadas = renovacao()
    gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

    await Promise.all([api.get('/teste/protegida'), api.get('/teste/protegida'), api.get('/teste/protegida')])

    expect(chamadas).toHaveLength(1)
  })

  it('refresh token recusado encerra a sessão e devolve o 401', async () => {
    const recebidos = protegida()
    renovacao()
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    gravarSessao({ accessToken: 'vencido', refreshToken: 'revogado' })

    await expect(api.get('/teste/protegida')).rejects.toMatchObject({ status: 401, message: 'Token expirado.' })

    expect(recebidos).toHaveLength(1)
    expect(lerSessao()).toBeNull()
    expect(ouvinte).toHaveBeenCalledTimes(1)
    cancelar()
  })

  it('auth-service fora do ar na renovação não derruba a sessão', async () => {
    protegida()
    servidor.use(http.post(`${BASE}/auth/refresh`, () => HttpResponse.error()))
    gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

    await expect(api.get('/teste/protegida')).rejects.toMatchObject({ status: 0 })
    expect(lerSessao()).toEqual({ accessToken: 'vencido', refreshToken: 'r' })
  })

  it('401 do login não tenta renovar', async () => {
    const chamadas = renovacao()
    servidor.use(
      http.post(`${BASE}/auth/login`, () => HttpResponse.json({ error: 'Credenciais inválidas.' }, { status: 401 })),
    )
    gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

    await expect(api.post('/auth/login', {})).rejects.toMatchObject({ status: 401 })
    expect(chamadas).toHaveLength(0)
    expect(lerSessao()).not.toBeNull()
  })

  it('rotas públicas da recuperação de senha não tentam renovar', async () => {
    const chamadas = renovacao()
    servidor.use(
      http.post(`${BASE}/auth/password-reset/verify`, () =>
        HttpResponse.json({ error: 'Não autorizado.' }, { status: 401 }),
      ),
    )
    gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

    await expect(api.post('/auth/password-reset/verify', {})).rejects.toMatchObject({ status: 401 })
    expect(chamadas).toHaveLength(0)
    expect(lerSessao()).not.toBeNull()
  })
})

describe('rotas sem renovação (SEM_RENOVACAO)', () => {
  /** Responde `status` em `caminho` (relativo a /api) e conta as chamadas. */
  function responder(metodo: 'get' | 'post', caminho: string, status: number, corpo: object = { error: 'x' }) {
    const chamadas: string[] = []
    servidor.use(
      http[metodo](`${BASE}${caminho}`, ({ request }) => {
        chamadas.push(request.headers.get('Authorization') ?? '')
        return HttpResponse.json(corpo, { status })
      }),
    )

    return chamadas
  }

  it.each([
    ['/auth/password-reset/request', 400, { error: 'Captcha inválido ou expirado.' }],
    ['/auth/password-reset/request', 429, { error: 'Aguarde.', retry_after_seconds: 60 }],
    ['/auth/password-reset/verify', 400, { error: 'Código inválido ou expirado.' }],
    ['/auth/password-reset/confirm', 400, { error: 'Solicitação de redefinição inválida ou expirada.' }],
    ['/auth/password-reset/confirm', 401, { error: 'Não autorizado.' }],
  ])('%s com %i e sessão velha: sem renovar, sem derrubar a sessão', async (caminho, status, corpo) => {
    const renovacoes = renovacao()
    const chamadas = responder('post', caminho, status, corpo)
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    gravarSessao({ accessToken: 'vencido', refreshToken: 'revogado' })

    await expect(api.post(caminho, {})).rejects.toMatchObject({ status, corpo })

    expect(chamadas).toHaveLength(1)
    expect(renovacoes).toHaveLength(0)
    expect(ouvinte).not.toHaveBeenCalled()
    expect(lerSessao()).toEqual({ accessToken: 'vencido', refreshToken: 'revogado' })
    cancelar()
  })

  it('o desafio do captcha (GET) também fica de fora', async () => {
    const renovacoes = renovacao()
    responder('get', '/auth/password-reset/challenge', 401)
    gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

    await expect(api.get('/auth/password-reset/challenge')).rejects.toMatchObject({ status: 401 })
    expect(renovacoes).toHaveLength(0)
  })

  it('401 do refresh (chamado pela api) não entra em laço de renovação', async () => {
    const renovacoes = renovacao()
    gravarSessao({ accessToken: 'vencido', refreshToken: 'x' })

    await expect(api.post('/auth/refresh', { refresh_token: 'x' })).rejects.toMatchObject({ status: 401 })
    expect(renovacoes).toHaveLength(1)
    expect(lerSessao()).not.toBeNull()
  })

  it.each([
    // Entradas sem `/` no fim continuam casando o caminho exato, como antes da troca para prefixo.
    '/auth/login/extra',
    '/auth/loginx',
    '/auth/refresh-x',
    // O prefixo só vale com a barra: parecido não é rota pública.
    '/auth/password-reset',
    '/auth/password-resetx/verify',
    '/auth/me',
    '/auth/settings/smtp',
  ])('%s com 401 ainda renova e repete', async (caminho) => {
    const renovacoes = renovacao()
    const recebidos: (string | null)[] = []
    servidor.use(
      http.post(`${BASE}${caminho}`, ({ request }) => {
        const cabecalho = request.headers.get('Authorization')
        recebidos.push(cabecalho)
        return cabecalho === 'Bearer novo'
          ? HttpResponse.json({ ok: true })
          : HttpResponse.json({ error: 'Token expirado.' }, { status: 401 })
      }),
    )
    gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

    await expect(api.post(caminho, {})).resolves.toEqual({ ok: true })
    expect(renovacoes).toHaveLength(1)
    expect(recebidos).toEqual(['Bearer vencido', 'Bearer novo'])
  })

  it('a query string não entra na comparação', async () => {
    const renovacoes = renovacao()
    responder('post', '/auth/password-reset/verify', 401)
    gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

    await expect(api.post('/auth/password-reset/verify', {}, { query: { a: 1 } })).rejects.toMatchObject({
      status: 401,
    })
    expect(renovacoes).toHaveLength(0)
  })
})
