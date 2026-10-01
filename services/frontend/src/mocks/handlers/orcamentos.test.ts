import { describe, expect, it } from 'vitest'
import { db } from '../db.ts'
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

const buscar = (query = '') => chamar('GET', `/budgets/search${query}`)

describe('mock server: GET /budgets/search (contrato 1.4)', () => {
  it('sem month usa o mês do relógio e deriva os valores das transações', async () => {
    const { status, corpo } = await buscar()

    expect(status).toBe(200)
    expect(corpo.month).toBe('2026-08')
    expect(corpo.budgets).toHaveLength(4)
    expect(corpo.budgets[2]).toEqual({
      id: 3,
      projectId: 3,
      projectName: 'Inclusão Digital',
      period: 'Mensal',
      amount: '40000.00',
      realized: '28500.00',
      planned: '0.00',
      available: '11500.00',
      income: '0.00',
      expenses: '28500.00',
      balance: '-28500.00',
      overLimit: false,
    })
    expect(corpo.budgets[0]).toMatchObject({ projectName: 'Reforço Escolar', planned: '5600.00', income: '48000.00' })
  })

  it('o mês de referência muda o realizado e o planejado', async () => {
    const julho = (await buscar('?month=2026-07')).corpo.budgets

    expect(julho[2]).toMatchObject({ realized: '0.00', available: '40000.00' })
    expect(julho[0]).toMatchObject({ income: '25000.00', planned: '0.00' })
  })

  it('o realizado é o mesmo "spent" da Visão geral', async () => {
    const orcamentos = (await buscar()).corpo.budgets
    const visaoGeral = (await chamar('GET', '/pages/visao-geral?month=2026-08')).corpo.budgetUsage

    expect(visaoGeral.map((uso: { spent: string }) => uso.spent)).toEqual(
      orcamentos.map((orcamento: { realized: string }) => orcamento.realized),
    )
  })

  it('filtra por projeto, período e acima do limite', async () => {
    db.orcamentos.atualizar(3, { amountCents: 2_000_000 })

    expect((await buscar('?projectId=1,3')).corpo.budgets.map((b: { id: number }) => b.id)).toEqual([1, 3])
    expect((await buscar('?period=Anual')).corpo.budgets).toEqual([])
    const acima = (await buscar('?overLimit=true')).corpo.budgets
    expect(acima).toHaveLength(1)
    expect(acima[0]).toMatchObject({ id: 3, overLimit: true, available: '-8500.00' })
  })

  it('parâmetro inválido é 400', async () => {
    expect((await buscar('?month=agosto')).status).toBe(400)
    expect((await buscar('?period=Trimestral')).status).toBe(400)
  })

  it('uma transação nova muda o card', async () => {
    const [modelo] = db.transacoes.listar()
    db.transacoes.inserir({ ...modelo, type: 'saida', status: 'pago', amountCents: 200_000, date: '2026-08-25', projectId: 2, recurrence: null })

    expect((await buscar()).corpo.budgets[1]).toMatchObject({ realized: '2000.00', available: '28000.00' })
  })
})

describe('mock server: escritas de /budgets (contrato 2.2)', () => {
  it('cria com 201 e devolve o card; janela anual soma o ano', async () => {
    const { status, corpo } = await chamar('POST', '/budgets', { projectId: 1, amount: '120000.00', period: 'Anual' })

    expect(status).toBe(201)
    expect(corpo).toMatchObject({
      id: 5,
      projectName: 'Reforço Escolar',
      period: 'Anual',
      amount: '120000.00',
      planned: '10100.00',
      income: '73000.00',
    })
    expect((await buscar()).corpo.budgets).toHaveLength(5)
  })

  it('409 para o segundo orçamento do mesmo projeto e período', async () => {
    const { status, corpo } = await chamar('POST', '/budgets', { projectId: 1, amount: '1000.00', period: 'Mensal' })

    expect(status).toBe(409)
    expect(corpo.error).toBe('Reforço Escolar já tem um orçamento mensal.')
    expect(db.orcamentos.listar()).toHaveLength(4)
  })

  it('400 para valor ou período inválido, 422 para projeto que não existe', async () => {
    expect((await chamar('POST', '/budgets', { projectId: 5, amount: '0.00', period: 'Mensal' })).status).toBe(400)
    expect((await chamar('POST', '/budgets', { projectId: 5, amount: 'mil', period: 'Mensal' })).status).toBe(400)
    expect((await chamar('POST', '/budgets', { projectId: 5, amount: '10.00', period: 'Diário' })).status).toBe(400)
    expect((await chamar('POST', '/budgets', { amount: '10.00', period: 'Mensal' })).status).toBe(400)
    expect((await chamar('POST', '/budgets', { projectId: 99, amount: '10.00', period: 'Mensal' })).status).toBe(422)
  })

  it('edita e recalcula o disponível e o alerta', async () => {
    const { status, corpo } = await chamar('PUT', '/budgets/3', { projectId: 3, amount: '20000.00', period: 'Mensal' })

    expect(status).toBe(200)
    expect(corpo).toMatchObject({ amount: '20000.00', realized: '28500.00', available: '-8500.00', overLimit: true })
  })

  it('editar não conflita consigo mesmo, mas conflita com outro', async () => {
    expect((await chamar('PUT', '/budgets/1', { projectId: 1, amount: '60000.00', period: 'Mensal' })).status).toBe(200)
    expect((await chamar('PUT', '/budgets/1', { projectId: 2, amount: '60000.00', period: 'Mensal' })).status).toBe(409)
    expect((await chamar('PUT', '/budgets/99', { projectId: 1, amount: '1.00', period: 'Mensal' })).status).toBe(404)
  })

  it('exclui com 204; a segunda vez é 404', async () => {
    expect(await chamar('DELETE', '/budgets/4')).toEqual({ status: 204, corpo: undefined })
    expect((await buscar()).corpo.budgets.map((b: { id: number }) => b.id)).toEqual([1, 2, 3])
    expect((await chamar('DELETE', '/budgets/4')).status).toBe(404)
  })

  it('respeita a falha forçada', async () => {
    armarFalha({ metodo: 'DELETE', caminho: '/budgets/4', status: 500, vezes: 1 })

    expect((await chamar('DELETE', '/budgets/4')).status).toBe(500)
    expect(db.orcamentos.obter(4)).toBeDefined()
  })
})
