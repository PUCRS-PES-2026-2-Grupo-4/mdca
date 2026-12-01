import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { armarFalha } from '../../mocks/falhas.ts'
import { servidor } from '../../mocks/node.ts'
import { api, ApiError, mensagemDeErro, urlDaApi } from './index.ts'
import { gravarSessao, lerSessao } from './sessao.ts'

const BASE = 'http://localhost/api'

async function erroDe(chamada: Promise<unknown>): Promise<ApiError> {
  const erro = await chamada.then(
    () => undefined,
    (motivo: unknown) => motivo,
  )
  expect(erro).toBeInstanceOf(ApiError)

  return erro as ApiError
}

describe('cliente HTTP', () => {
  it('devolve o JSON da resposta', async () => {
    servidor.use(http.get(`${BASE}/teste/itens`, () => HttpResponse.json({ itens: [1, 2] })))

    await expect(api.get('/teste/itens')).resolves.toEqual({ itens: [1, 2] })
  })

  it('monta a query: vazios ficam de fora e listas vão separadas por vírgula', async () => {
    let recebida = ''
    servidor.use(
      http.get(`${BASE}/teste/busca`, ({ request }) => {
        recebida = new URL(request.url).search
        return HttpResponse.json({})
      }),
    )

    await api.get('/teste/busca', {
      query: { month: '2026-08', type: ['entrada', 'saida'], categoryId: [], search: '', projectId: undefined, overLimit: true, page: 0 },
    })

    expect(recebida).toBe('?month=2026-08&type=entrada%2Csaida&overLimit=true&page=0')
  })

  it('manda o corpo como JSON no POST e no PUT', async () => {
    const recebidos: unknown[] = []
    const eco = async ({ request }: { request: Request }) => {
      recebidos.push({ tipo: request.headers.get('Content-Type'), corpo: await request.json() })
      return HttpResponse.json({ ok: true }, { status: 201 })
    }
    servidor.use(http.post(`${BASE}/teste/itens`, eco), http.put(`${BASE}/teste/itens/7`, eco))

    await expect(api.post('/teste/itens', { nome: 'a' })).resolves.toEqual({ ok: true })
    await api.put('/teste/itens/7', { nome: 'b' })

    expect(recebidos).toEqual([
      { tipo: 'application/json', corpo: { nome: 'a' } },
      { tipo: 'application/json', corpo: { nome: 'b' } },
    ])
  })

  it('aceita resposta sem corpo (204)', async () => {
    servidor.use(http.delete(`${BASE}/teste/itens/7`, () => new HttpResponse(null, { status: 204 })))

    await expect(api.delete('/teste/itens/7')).resolves.toBeUndefined()
  })

  it.each([400, 404, 409, 422, 500])('transforma o erro %i do contrato em ApiError', async (status) => {
    servidor.use(
      http.get(`${BASE}/teste/erro`, () => HttpResponse.json({ error: 'valor inválido' }, { status })),
    )

    const erro = await erroDe(api.get('/teste/erro'))

    expect(erro.status).toBe(status)
    expect(erro.message).toBe('valor inválido')
    expect(erro.corpo).toEqual({ error: 'valor inválido' })
    expect(mensagemDeErro(erro)).toBe('valor inválido')
  })

  it('usa uma mensagem padrão quando o erro não vem no formato do contrato', async () => {
    servidor.use(http.get(`${BASE}/teste/erro`, () => new HttpResponse('<html>Bad Gateway</html>', { status: 502 })))

    const erro = await erroDe(api.get('/teste/erro'))

    expect(erro.status).toBe(502)
    expect(erro.message).toBe('Algo deu errado. Tente de novo.')
    expect(erro.corpo).toBe('<html>Bad Gateway</html>')
  })

  it.each(['', '   '])('usa a mensagem padrão quando o erro vem em branco (%j)', async (texto) => {
    servidor.use(http.get(`${BASE}/teste/erro`, () => HttpResponse.json({ error: texto }, { status: 400 })))

    const erro = await erroDe(api.get('/teste/erro'))

    expect(erro.status).toBe(400)
    expect(erro.message).toBe('Algo deu errado. Tente de novo.')
  })

  it('falha de rede vira ApiError com status 0', async () => {
    servidor.use(http.get(`${BASE}/teste/fora`, () => HttpResponse.error()))

    const erro = await erroDe(api.get('/teste/fora'))

    expect(erro.status).toBe(0)
    expect(erro.message).toBe('Não foi possível falar com o servidor.')
  })

  it('deixa o cancelamento passar como AbortError', async () => {
    servidor.use(http.get(`${BASE}/teste/itens`, () => HttpResponse.json({})))
    const controle = new AbortController()
    controle.abort()

    await expect(api.get('/teste/itens', { signal: controle.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('envia arquivo como multipart, sem forçar o Content-Type', async () => {
    let recebido: { tipo: string | null; nome?: string } = { tipo: null }
    servidor.use(
      http.post(`${BASE}/teste/anexos`, async ({ request }) => {
        const arquivo = (await request.formData()).get('file') as File
        recebido = { tipo: request.headers.get('Content-Type'), nome: arquivo.name }
        return HttpResponse.json({ id: 1 }, { status: 201 })
      }),
    )
    const formulario = new FormData()
    formulario.append('file', new File(['conteúdo'], 'nota.pdf', { type: 'application/pdf' }))

    await expect(api.enviarArquivo('/teste/anexos', formulario)).resolves.toEqual({ id: 1 })
    expect(recebido.nome).toBe('nota.pdf')
    expect(recebido.tipo).toMatch(/^multipart\/form-data; boundary=/)
  })

  it('baixa arquivo com o nome sugerido pelo servidor', async () => {
    servidor.use(
      http.get(`${BASE}/teste/exportar.ics`, () =>
        new HttpResponse('BEGIN:VCALENDAR', {
          headers: { 'Content-Type': 'text/calendar', 'Content-Disposition': 'attachment; filename="pendencias.ics"' },
        }),
      ),
    )

    const { blob, nome } = await api.baixar('/teste/exportar.ics')

    expect(nome).toBe('pendencias.ics')
    expect(await blob.text()).toBe('BEGIN:VCALENDAR')
  })

  it('baixa arquivo por POST quando pedido', async () => {
    servidor.use(http.post(`${BASE}/teste/exportar.ics`, () => new HttpResponse('BEGIN:VCALENDAR')))

    const { blob } = await api.baixar('/teste/exportar.ics', { metodo: 'POST' })

    expect(await blob.text()).toBe('BEGIN:VCALENDAR')
  })

  it('fala com o mock server do financeiro: rota sem handler e falha forçada', async () => {
    const semHandler = await erroDe(api.get('/financeiro/rota-que-nao-existe'))
    expect(semHandler.status).toBe(501)
    expect(semHandler.message).toBe('Rota não implementada no mock: GET /rota-que-nao-existe')

    armarFalha({ metodo: 'GET', caminho: '/rota-que-nao-existe', status: 422, mensagem: 'categoria inválida' })
    const forcada = await erroDe(api.get('/financeiro/rota-que-nao-existe'))
    expect(forcada.status).toBe(422)
    expect(forcada.message).toBe('categoria inválida')
  })

  it('mensagemDeErro cai no padrão para o que não é ApiError', () => {
    expect(mensagemDeErro(new Error('detalhe interno'))).toBe('Algo deu errado. Tente de novo.')
    expect(mensagemDeErro(undefined, 'Não foi possível salvar.')).toBe('Não foi possível salvar.')
  })
})

describe('URLs dos serviços em config.js', () => {
  afterEach(() => {
    delete globalThis.__MDCA_CONFIG__
  })

  it('manda cada serviço à sua URL, com o prefixo de rotas dele', () => {
    globalThis.__MDCA_CONFIG__ = {
      AUTH_API_URL: 'https://auth.exemplo',
      FINANCEIRO_API_URL: 'https://financeiro.exemplo/',
      GESTAO_API_URL: 'https://gestao.exemplo',
    }

    expect(urlDaApi('/auth/login')).toBe('https://auth.exemplo/api/v1/login')
    expect(urlDaApi('/financeiro/transactions/search', { page: 2 })).toBe(
      'https://financeiro.exemplo/api/v1/transactions/search?page=2',
    )
    expect(urlDaApi('/gestao/projetos/')).toBe('https://gestao.exemplo/projetos/')
  })

  it('sem a URL do serviço, usa a base padrão (o proxy)', () => {
    globalThis.__MDCA_CONFIG__ = { AUTH_API_URL: 'https://auth.exemplo', GESTAO_API_URL: '' }

    expect(urlDaApi('/gestao/projetos/')).toBe(`${BASE}/gestao/projetos/`)
    expect(urlDaApi('/financeiro/categories')).toBe(`${BASE}/financeiro/categories`)
    // `constructor` não pode casar com o protótipo do mapa de serviços.
    expect(urlDaApi('/constructor/x')).toBe(`${BASE}/constructor/x`)
  })

  it('a renovação da sessão também vai à URL do auth-service', async () => {
    globalThis.__MDCA_CONFIG__ = { AUTH_API_URL: 'https://auth.exemplo' }
    gravarSessao({ accessToken: 'velho', refreshToken: 'r1' })
    let tentativas = 0
    servidor.use(
      http.get(`${BASE}/teste/protegido`, () =>
        ++tentativas === 1 ? new HttpResponse(null, { status: 401 }) : HttpResponse.json({ ok: true }),
      ),
      http.post('https://auth.exemplo/api/v1/refresh', () => HttpResponse.json({ access_token: 'novo' })),
    )

    await expect(api.get('/teste/protegido')).resolves.toEqual({ ok: true })
    expect(lerSessao()?.accessToken).toBe('novo')
  })
})
