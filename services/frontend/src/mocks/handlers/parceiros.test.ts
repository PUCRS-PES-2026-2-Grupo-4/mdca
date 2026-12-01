import { describe, expect, it } from 'vitest'
import { armarFalha } from '../falhas.ts'

const BASE = 'http://localhost/api/financeiro'

async function chamar(metodo: string, caminho: string, corpo?: unknown) {
  const resposta = await fetch(`${BASE}${caminho}`, {
    method: metodo,
    headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  const texto = await resposta.text()

  return { status: resposta.status, corpo: texto ? JSON.parse(texto) : undefined }
}

const pedir = (caminho: string) => chamar('GET', caminho)

describe('mock server: tela de Parceiros (contrato 1.6)', () => {
  it('GET /pages/parceiros calcula totais, última contribuição e histórico', async () => {
    const { status, corpo } = await pedir('/pages/parceiros')

    expect(status).toBe(200)
    expect(corpo.partners).toHaveLength(5)
    expect(corpo.partners[0]).toMatchObject({
      id: 1,
      name: 'Parceiro A',
      type: 'Empresa',
      email: 'contato@parceiroa.org.br',
      phone: '(11) 4002-8922',
      recurring: true,
      total: '15000.00',
      contributions: 1,
      lastContribution: '2026-08-20',
      projects: ['Reforço Escolar'],
      history: [
        {
          id: 90,
          description: 'Doação mensal — Parceiro A',
          amount: '15000.00',
          date: '2026-08-20',
        },
      ],
    })
    expect(corpo.partners[0].contributionsByMonth).toEqual([
      { month: '2026-03', amount: '0.00' },
      { month: '2026-04', amount: '0.00' },
      { month: '2026-05', amount: '0.00' },
      { month: '2026-06', amount: '0.00' },
      { month: '2026-07', amount: '0.00' },
      { month: '2026-08', amount: '15000.00' },
    ])
  })

  it('só entradas pagas contam como contribuição', async () => {
    const { corpo } = await pedir('/pages/parceiros')
    const [, igreja, empresa, instituto, maria] = corpo.partners

    expect(igreja).toMatchObject({ total: '1200.00', contributions: 1, recurring: true, projects: ['Geral'] })
    expect(empresa).toMatchObject({ total: '42000.00', contributions: 1, recurring: false, projects: ['Futsal Comunitário'] })
    // O Instituto só tem entradas pendentes; a Maria não tem nenhuma.
    expect(instituto).toMatchObject({
      total: '0.00',
      contributions: 0,
      lastContribution: null,
      projects: [],
      history: [],
    })
    expect(maria).toMatchObject({ total: '0.00', contributions: 0, lastContribution: null, history: [] })
  })

  it('acompanha um lançamento gravado no store', async () => {
    await chamar('POST', '/transactions', {
      type: 'entrada',
      description: 'Doação extra',
      amount: '500.00',
      date: '2026-08-25',
      categoryId: 1,
      projectId: 3,
      accountId: 7,
      status: 'pago',
      partnerId: 5,
    })

    const { corpo } = await pedir('/pages/parceiros')
    const maria = corpo.partners.find((parceiro: { id: number }) => parceiro.id === 5)

    expect(maria).toMatchObject({
      total: '500.00',
      contributions: 1,
      lastContribution: '2026-08-25',
      projects: ['Inclusão Digital'],
    })
  })

  it('respeita a falha forçada', async () => {
    armarFalha({ metodo: 'GET', caminho: '/pages/parceiros', status: 500 })

    expect((await pedir('/pages/parceiros')).status).toBe(500)
  })

  describe('POST /partners', () => {
    it('cria com 201, tira os espaços do nome e devolve o lookup', async () => {
      expect(await chamar('POST', '/partners', { name: '  Novo Parceiro  ' })).toEqual({
        status: 201,
        corpo: { id: 6, name: 'Novo Parceiro' },
      })

      const { corpo } = await pedir('/pages/parceiros')
      expect(corpo.partners.at(-1)).toMatchObject({
        id: 6,
        name: 'Novo Parceiro',
        type: 'Outro',
        email: '',
        phone: '',
        total: '0.00',
        contributions: 0,
        lastContribution: null,
        projects: [],
        history: [],
      })

      // O lookup continua sendo só `{ id, name }`.
      expect((await pedir('/partners')).corpo.at(-1)).toEqual({ id: 6, name: 'Novo Parceiro' })
    })

    it.each([
      ['sem nome', {}, 400, 'o nome do parceiro é obrigatório'],
      ['nome em branco', { name: '   ' }, 400, 'o nome do parceiro é obrigatório'],
      ['nome repetido', { name: 'Parceiro A' }, 409, 'já existe um parceiro com esse nome'],
      ['nome com 121 caracteres', { name: 'ç'.repeat(121) }, 400, 'Nome muito longo: máximo 120 caracteres.'],
    ])('recusa %s', async (_caso, corpo, status, mensagem) => {
      expect(await chamar('POST', '/partners', corpo)).toEqual({ status, corpo: { error: mensagem } })
    })

    // `partners.name` é VARCHAR(120): conta caracteres (code points) do nome sem os espaços das pontas.
    it.each([
      ['120 acentuados', 'ç'.repeat(120)],
      ['120 emojis (240 unidades UTF-16)', '😀'.repeat(120)],
      ['120 com espaços nas pontas', `  ${'ã'.repeat(120)}  `],
    ])('aceita nome no limite: %s', async (_caso, name) => {
      const { status, corpo } = await chamar('POST', '/partners', { name })

      expect(status).toBe(201)
      expect(corpo.name).toBe(name.trim())
    })
  })
})
