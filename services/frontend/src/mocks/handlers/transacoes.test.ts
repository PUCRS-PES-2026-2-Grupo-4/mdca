import { describe, expect, it } from 'vitest'
import type { TransactionSearchResponseDto } from '../../api/services/financeiro/contrato.ts'
import { db } from '../db.ts'

const BASE = 'http://localhost/api/financeiro'

async function buscar(query = '') {
  const resposta = await fetch(`${BASE}/transactions/search${query}`)

  return { status: resposta.status, corpo: (await resposta.json()) as TransactionSearchResponseDto & { error?: string } }
}

describe('mock server: GET /transactions/search (contrato 1.2)', () => {
  it('devolve transactions, count e metrics no formato do contrato', async () => {
    const { status, corpo } = await buscar('?month=2026-08')

    expect(status).toBe(200)
    expect(corpo.count).toBe(15)
    expect(corpo.metrics).toEqual({ income: '91200.00', expenses: '45890.00', balance: '45310.00', receivable: '8000.00', payable: '42600.00' })
    expect(corpo.transactions.find((transacao) => transacao.id === 90)).toEqual({
      id: 90,
      description: 'Doação mensal — Parceiro A',
      type: 'entrada',
      status: 'pago',
      amount: '15000.00',
      date: '2026-08-20',
      categoryId: 1,
      categoryName: 'Doações',
      projectId: 1,
      projectName: 'Reforço Escolar',
      accountId: 2,
      accountName: 'Poupança — Caixa',
      recurring: true,
      cancelReason: null,
      partnerId: 1,
      partnerName: 'Parceiro A',
      notes: '',
      attachments: [{ id: 2, name: 'comprovante-pix.png', url: expect.stringMatching(/^blob:/) }],
      recurrence: { frequency: 'mensal', end: { mode: 'nunca' } },
    })
  })

  it('ordena pela data, mais recente primeiro, e desempata pelo mais novo', async () => {
    const { corpo } = await buscar('?month=2026-08')
    const datas = corpo.transactions.map((transacao) => transacao.date)

    expect(datas).toEqual([...datas].sort().reverse())
    // 83 e 79 são do mesmo dia (05/08): o de id maior vem antes.
    const ids = corpo.transactions.map((transacao) => transacao.id)
    expect(ids.indexOf(83)).toBeLessThan(ids.indexOf(79))
  })

  it('sem month, traz todos os meses', async () => {
    const { corpo } = await buscar()

    expect(corpo.count).toBe(21)
    expect(corpo.metrics.balance).toBe('35510.00')
  })

  it.each([
    ['?month=2026-08&type=entrada', 6, { receivable: '8000.00', payable: '0.00' }],
    ['?month=2026-08&type=entrada,saida', 12, {}],
    ['?month=2026-08&status=cancelado', 1, { income: '0.00', receivable: '0.00', payable: '0.00' }],
    ['?month=2026-08&status=pago,pendente', 14, {}],
    ['?month=2026-08&categoryId=7', 2, { expenses: '14190.00' }],
    ['?month=2026-08&categoryId=1,3', 4, {}],
    ['?month=2026-08&projectId=1', 4, { income: '48000.00', receivable: '0.00', payable: '5600.00' }],
    ['?month=2026-08&accountId=4', 2, {}],
    ['?month=2026-08&search=doacao', 3, { income: '16200.00', receivable: '8000.00', payable: '0.00' }],
    ['?month=2026-08&search=DOAÇÃO', 3, {}],
    ['?month=2026-07', 3, { balance: '-9800.00' }],
    ['?month=2026-09', 3, { income: '0.00', receivable: '8000.00', payable: '7700.00' }],
    ['?month=2026-08&type=saida&projectId=3&status=pago', 1, { expenses: '28500.00' }],
  ])('filtra %s', async (query, quantos, metricas) => {
    const { status, corpo } = await buscar(query)

    expect(status).toBe(200)
    expect(corpo.count).toBe(quantos)
    expect(corpo.transactions).toHaveLength(quantos)
    expect(corpo.metrics).toMatchObject(metricas)
  })

  it('from e to valem mais que month', async () => {
    const { corpo } = await buscar('?month=2026-07&from=2026-08-20&to=2026-08-25')

    expect(corpo.transactions.map((transacao) => transacao.id)).toEqual([77, 91, 90])
  })

  it('reflete o que mudou no banco', async () => {
    db.transacoes.atualizar(91, { status: 'cancelado', cancelReason: 'duplicidade' })

    const { corpo } = await buscar('?month=2026-08')
    expect(corpo.metrics.expenses).toBe('17390.00')
    expect(corpo.transactions.find((transacao) => transacao.id === 91)?.cancelReason).toBe('duplicidade')
  })

  it.each([
    ['?month=2026-13', 'month inválido'],
    ['?month=agosto', 'month inválido'],
    ['?type=receita', 'type inválido'],
    ['?status=aberto', 'status inválido'],
    ['?categoryId=abc', 'categoryId inválido'],
    ['?projectId=0', 'projectId inválido'],
    ['?from=25/08/2026', 'from inválido'],
  ])('responde 400 para %s', async (query, mensagem) => {
    const { status, corpo } = await buscar(query)

    expect(status).toBe(400)
    expect(corpo.error).toContain(mensagem)
  })
})
