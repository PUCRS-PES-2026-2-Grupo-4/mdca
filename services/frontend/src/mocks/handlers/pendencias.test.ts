import { describe, expect, it } from 'vitest'
import { armarFalha } from '../falhas.ts'

const BASE = 'http://localhost/api/financeiro/transactions/pending/search'

async function pedir(query = '') {
  const resposta = await fetch(`${BASE}${query}`)

  return { status: resposta.status, corpo: await resposta.json() }
}

describe('mock server: GET /transactions/pending/search (contrato 1.3)', () => {
  it('sem parâmetros usa 30d e devolve o formato do contrato', async () => {
    const { status, corpo } = await pedir()

    expect(status).toBe(200)
    expect(corpo.today).toBe('2026-08-25')
    expect(corpo.total).toBe(7)
    expect(corpo.groups[0].key).toBe('atrasadas')
    expect(corpo.groups[0].items[0]).toMatchObject({
      id: 79,
      description: 'Folha de pagamento — Agosto',
      type: 'saida',
      status: 'pendente',
      amount: '32000.00',
      date: '2026-08-05',
      projectName: 'Geral',
      recurring: true,
    })
    expect(corpo.metrics).toEqual({
      currentBalance: '35510.00',
      receivable: '16000.00',
      payable: '45800.00',
      projectedBalance30d: '-19480.00',
    })
    expect(corpo.projection).toEqual([
      { milestone: 'atrasadas', balance: '11510.00' },
      { milestone: 'hoje', balance: '11510.00' },
      { milestone: '+7d', balance: '-1090.00' },
      { milestone: '+14d', balance: '-23890.00' },
      { milestone: '+30d', balance: '-19480.00' },
    ])
  })

  it('period recorta a lista; projectId recorta tudo', async () => {
    const atrasadas = await pedir('?period=atrasadas')
    const reforco = await pedir('?period=todas&projectId=1')

    expect(atrasadas.corpo).toMatchObject({ total: 2, metrics: { currentBalance: '35510.00', payable: '32000.00' } })
    expect(reforco.corpo).toMatchObject({ total: 3, metrics: { currentBalance: '73000.00', payable: '10100.00' } })
  })

  it('aceita vários projetos separados por vírgula', async () => {
    expect((await pedir('?period=todas&projectId=1,4')).corpo.total).toBe(4)
  })

  it('parâmetro inválido é 400', async () => {
    const periodo = await pedir('?period=mes')
    const projeto = await pedir('?projectId=abc')

    expect(periodo.status).toBe(400)
    expect(periodo.corpo.error).toContain('period')
    expect(projeto.status).toBe(400)
  })

  it('não é confundida com a busca de lançamentos e respeita a falha forçada', async () => {
    armarFalha({ metodo: 'GET', caminho: '/transactions/pending/search', status: 500, vezes: 1 })

    expect((await pedir()).status).toBe(500)
    expect((await pedir()).corpo.groups).toBeDefined()
  })
})
