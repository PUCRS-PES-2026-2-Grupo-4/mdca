import { describe, expect, it } from 'vitest'
import { db } from '../db.ts'
import { armarFalha } from '../falhas.ts'

const BASE = 'http://localhost/api/financeiro'

async function pedir(caminho: string) {
  const resposta = await fetch(`${BASE}${caminho}`)

  return { status: resposta.status, corpo: await resposta.json() }
}

describe('mock server: GET /pages/visao-geral (contrato 1.1)', () => {
  it('agosto: resultado em string decimal e o formato do contrato', async () => {
    const { status, corpo } = await pedir('/pages/visao-geral?month=2026-08')

    expect(status).toBe(200)
    expect(corpo.month).toBe('2026-08')
    expect(corpo.result).toEqual({
      income: '91200.00',
      expenses: '45890.00',
      balance: '45310.00',
      receivable: '8000.00',
      payable: '42600.00',
      projectedBalance30d: '-19480.00',
    })
    expect(corpo.activeRecurringCount).toBe(7)
    expect(corpo.latestTransactions.map((item: { id: number }) => item.id)).toEqual([91, 90, 89])
    expect(corpo.latestTransactions[0]).toMatchObject({
      id: 91,
      description: 'Contrato Dev — Sprint 14',
      amount: '28500.00',
      categoryName: 'Pessoal',
      projectName: 'Inclusão Digital',
    })
    expect(corpo.upcomingDue.map((item: { id: number }) => item.id)).toEqual([79, 77, 78])
    expect(corpo.expensesByCategory[0]).toEqual({ categoryId: 6, categoryName: 'Pessoal', amount: '28500.00', pct: 62.1 })
    expect(corpo.incomeByCategory[0]).toEqual({ categoryId: 2, categoryName: 'Patrocínio', amount: '42000.00', pct: 46.1 })
    expect(corpo.budgetUsage[2]).toEqual({
      projectId: 3,
      projectName: 'Inclusão Digital',
      total: '40000.00',
      spent: '28500.00',
      pct: 71.3,
    })
  })

  it('a linha de total fecha com o resultado do mês', async () => {
    const { corpo } = await pedir('/pages/visao-geral?month=2026-08')

    expect(corpo.byProject[0]).toEqual({
      projectId: 5,
      projectName: 'Geral',
      income: '1200.00',
      expenses: '17390.00',
      balance: '-16190.00',
      receivable: '0.00',
      payable: '32000.00',
    })
    expect(corpo.totalByProject).toEqual({
      income: '91200.00',
      expenses: '45890.00',
      balance: '45310.00',
      receivable: '8000.00',
      payable: '42600.00',
    })
  })

  it('julho fecha negativo; setembro só tem pendentes', async () => {
    const julho = await pedir('/pages/visao-geral?month=2026-07')
    const setembro = await pedir('/pages/visao-geral?month=2026-09')

    expect(julho.corpo.result).toMatchObject({ balance: '-9800.00', receivable: '0.00', payable: '0.00' })
    expect(setembro.corpo.result).toMatchObject({ income: '0.00', expenses: '0.00', receivable: '8000.00', payable: '7700.00' })
    expect(setembro.corpo.expensesByCategory).toEqual([])
  })

  it('sem month usa o mês do relógio do mock', async () => {
    expect((await pedir('/pages/visao-geral')).corpo.month).toBe('2026-08')
  })

  it('month fora do formato é 400', async () => {
    const { status, corpo } = await pedir('/pages/visao-geral?month=agosto')

    expect(status).toBe(400)
    expect(corpo.error).toContain('month')
  })

  it('reflete uma transação gravada no store', async () => {
    const [modelo] = db.transacoes.listar()
    db.transacoes.inserir({ ...modelo, type: 'entrada', status: 'pago', amountCents: 100_000, date: '2026-08-25', recurrence: null })

    expect((await pedir('/pages/visao-geral?month=2026-08')).corpo.result).toMatchObject({
      income: '92200.00',
      balance: '46310.00',
    })
  })

  it('respeita a falha forçada', async () => {
    armarFalha({ metodo: 'GET', caminho: '/pages/visao-geral', status: 500 })

    expect((await pedir('/pages/visao-geral?month=2026-08')).status).toBe(500)
  })
})
