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

  it('401 também com o token renovado encerra a sessão e devolve o 401', async () => {
    const recebidos: (string | null)[] = []
    servidor.use(
      http.get(`${BASE}/teste/recusa-sempre`, ({ request }) => {
        recebidos.push(request.headers.get('Authorization'))

        return HttpResponse.json({ error: 'Usuário desativado.' }, { status: 401 })
      }),
    )
    const chamadas = renovacao()
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

    await expect(api.get('/teste/recusa-sempre')).rejects.toMatchObject({
      status: 401,
      message: 'Usuário desativado.',
    })

    expect(recebidos).toEqual(['Bearer vencido', 'Bearer novo'])
    expect(chamadas).toHaveLength(1)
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
})
