import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { servidor } from '../../mocks/node.ts'
import { api } from './index.ts'
import { aoEncerrarSessao, gravarSessao, lerSessao, limparSessao } from './sessao.ts'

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

  /**
   * Rota de teste que recusa qualquer token, como um serviço que não aceita mais o usuário
   * (ex.: apagado entre a renovação e a chamada). `aoReceber` roda antes de cada resposta.
   */
  function recusaSempre(aoReceber: (cabecalho: string | null) => void = () => {}) {
    const recebidos: (string | null)[] = []
    servidor.use(
      http.get(`${BASE}/teste/recusa-sempre`, ({ request }) => {
        const cabecalho = request.headers.get('Authorization')
        recebidos.push(cabecalho)
        aoReceber(cabecalho)

        return HttpResponse.json({ error: 'Usuário não encontrado.' }, { status: 401 })
      }),
    )

    return recebidos
  }

  it('401 também com o token renovado encerra a sessão e devolve o 401', async () => {
    const recebidos = recusaSempre()
    const chamadas = renovacao()
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

      await expect(api.get('/teste/recusa-sempre')).rejects.toMatchObject({
        status: 401,
        message: 'Usuário não encontrado.',
      })

      expect(recebidos).toEqual(['Bearer vencido', 'Bearer novo'])
      expect(chamadas).toHaveLength(1)
      expect(lerSessao()).toBeNull()
      expect(ouvinte).toHaveBeenCalledTimes(1)
    } finally {
      cancelar()
    }
  })

  it('várias requisições com 401 também após a renovação avisam uma vez só', async () => {
    recusaSempre()
    const chamadas = renovacao()
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

      const resultados = await Promise.allSettled([
        api.get('/teste/recusa-sempre'),
        api.get('/teste/recusa-sempre'),
        api.get('/teste/recusa-sempre'),
      ])

      expect(resultados.map((resultado) => resultado.status)).toEqual(['rejected', 'rejected', 'rejected'])
      expect(chamadas).toHaveLength(1)
      expect(lerSessao()).toBeNull()
      expect(ouvinte).toHaveBeenCalledTimes(1)
    } finally {
      cancelar()
    }
  })

  it('entrar de novo enquanto a repetição corre mantém a sessão nova', async () => {
    // O login novo (em outra aba, ou depois de voltar ao login) chega antes do 401 da repetição.
    recusaSempre((cabecalho) => {
      if (cabecalho === 'Bearer novo') gravarSessao({ accessToken: 'outro', refreshToken: 'r2' })
    })
    renovacao()
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

      await expect(api.get('/teste/recusa-sempre')).rejects.toMatchObject({ status: 401 })

      expect(lerSessao()).toEqual({ accessToken: 'outro', refreshToken: 'r2' })
      expect(ouvinte).not.toHaveBeenCalled()
    } finally {
      cancelar()
    }
  })

  it('sair enquanto a renovação corre não avisa que a sessão expirou', async () => {
    const recebidos = recusaSempre()
    servidor.use(
      http.post(`${BASE}/auth/refresh`, () => {
        limparSessao() // o que `sair()` faz antes de chamar o servidor
        return HttpResponse.json({ access_token: 'novo' })
      }),
    )
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      gravarSessao({ accessToken: 'vencido', refreshToken: 'r' })

      await expect(api.get('/teste/recusa-sempre')).rejects.toMatchObject({ status: 401 })

      expect(recebidos).toEqual(['Bearer vencido', null])
      expect(lerSessao()).toBeNull()
      expect(ouvinte).not.toHaveBeenCalled()
    } finally {
      cancelar()
    }
  })

  it('várias requisições com o refresh token recusado avisam uma vez só', async () => {
    protegida()
    renovacao()
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      gravarSessao({ accessToken: 'vencido', refreshToken: 'revogado' })

      await Promise.allSettled([api.get('/teste/protegida'), api.get('/teste/protegida')])

      expect(lerSessao()).toBeNull()
      expect(ouvinte).toHaveBeenCalledTimes(1)
    } finally {
      cancelar()
    }
  })

  it('refresh token recusado depois de entrar de novo mantém a sessão nova', async () => {
    protegida()
    servidor.use(
      http.post(`${BASE}/auth/refresh`, () => {
        gravarSessao({ accessToken: 'outro', refreshToken: 'r2' }) // login novo durante a renovação
        return HttpResponse.json({ error: 'Token de refresh inválido.' }, { status: 401 })
      }),
    )
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      gravarSessao({ accessToken: 'vencido', refreshToken: 'revogado' })

      await expect(api.get('/teste/protegida')).rejects.toMatchObject({ status: 401 })

      expect(lerSessao()).toEqual({ accessToken: 'outro', refreshToken: 'r2' })
      expect(ouvinte).not.toHaveBeenCalled()
    } finally {
      cancelar()
    }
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
