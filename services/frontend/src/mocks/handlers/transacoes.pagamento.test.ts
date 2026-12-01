import { describe, expect, it } from 'vitest'
import { db } from '../db.ts'

const BASE = 'http://localhost/api/financeiro'

async function pagar(id: number, corpo?: unknown) {
  const resposta = await fetch(`${BASE}/transactions/${id}/payment`, {
    method: 'POST',
    headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })

  return { status: resposta.status, corpo: await resposta.json() }
}

const pegar = async (caminho: string) => (await fetch(`${BASE}${caminho}`)).json()

describe('mock server: POST /transactions/{id}/payment (contrato 2.1)', () => {
  it('pendência avulsa: cria o lançamento pago de hoje e some da lista', async () => {
    const { status, corpo } = await pagar(78)

    expect(status).toBe(200)
    expect(corpo.pending).toBeNull()
    expect(corpo.transaction).toMatchObject({
      description: 'Oficina de teatro — Materiais',
      type: 'saida',
      status: 'pago',
      amount: '1800.00',
      date: '2026-08-25',
      projectName: 'Saúde em Movimento',
    })
    expect(corpo.transaction.id).not.toBe(78)
    expect(db.transacoes.obter(78)).toBeUndefined()

    const pendencias = await pegar('/transactions/pending/search')
    expect(pendencias.total).toBe(6)
    expect(pendencias.metrics).toMatchObject({ currentBalance: '33710.00', payable: '44000.00' })
  })

  it('o pagamento aparece nas outras rotas', async () => {
    await pagar(78)

    const lancamentos = await pegar('/transactions/search?month=2026-08')
    const visaoGeral = await pegar('/pages/visao-geral?month=2026-08')

    expect(lancamentos.count).toBe(15)
    expect(lancamentos.metrics).toMatchObject({ expenses: '47690.00', receivable: '8000.00', payable: '40800.00' })
    expect(visaoGeral.byProject.find((linha: { projectId: number }) => linha.projectId === 4)).toMatchObject({
      expenses: '1800.00',
      receivable: '0.00',
      payable: '0.00',
    })
    expect(visaoGeral.budgetUsage.find((uso: { projectId: number }) => uso.projectId === 4)).toMatchObject({ spent: '1800.00' })
  })

  it('aceita a data do pagamento no corpo', async () => {
    const { corpo } = await pagar(77, { date: '2026-08-24' })

    expect(corpo.transaction).toMatchObject({ type: 'entrada', status: 'pago', date: '2026-08-24', amount: '8000.00' })
  })

  it('recorrente: paga esta ocorrência e a pendência vai para a próxima', async () => {
    const { corpo } = await pagar(79)

    expect(corpo.transaction).toMatchObject({ status: 'pago', date: '2026-08-25', amount: '32000.00', recurring: true })
    expect(corpo.pending).toMatchObject({ id: 79, status: 'pendente', date: '2026-09-05', recurring: true })

    const pendencias = await pegar('/transactions/pending/search')
    expect(pendencias.total).toBe(7)
    expect(pendencias.groups[0].items.map((item: { id: number }) => item.id)).toEqual([77])
    expect(pendencias.groups.at(-1)).toMatchObject({ key: '2026-09-05' })
    expect(pendencias.metrics.currentBalance).toBe('3510.00')
  })

  it('os anexos da pendência consumida passam para o lançamento criado', async () => {
    db.anexos.inserir({ transactionId: 78, name: 'orcamento.pdf', url: 'blob:teste' })

    const { corpo } = await pagar(78)

    expect(corpo.transaction.attachments).toEqual([expect.objectContaining({ name: 'orcamento.pdf' })])
  })

  it('404 para id desconhecido, 409 para o que não está pendente, 400 para data inválida', async () => {
    expect((await pagar(9999)).status).toBe(404)
    expect((await pagar(91)).status).toBe(409)
    expect((await pagar(81)).status).toBe(409)
    expect((await pagar(78, { date: '25/08/2026' })).status).toBe(400)
    expect(db.transacoes.obter(78)?.status).toBe('pendente')
  })

  it('pagar duas vezes a mesma pendência avulsa dá 404 na segunda', async () => {
    expect((await pagar(78)).status).toBe(200)
    expect((await pagar(78)).status).toBe(404)
  })
})
