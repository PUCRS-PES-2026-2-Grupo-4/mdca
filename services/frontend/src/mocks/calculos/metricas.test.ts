import { describe, expect, it } from 'vitest'
import { db } from '../db.ts'
import { calcularMetricas } from './metricas.ts'
import { normalizar } from './texto.ts'

describe('métricas dos lançamentos', () => {
  const doMes = (mes: string) => db.transacoes.listar().filter((linha) => linha.date.startsWith(mes))

  it('agosto da semente', () => {
    expect(calcularMetricas(doMes('2026-08'))).toEqual({
      incomeCents: 9_120_000,
      expensesCents: 4_589_000,
      balanceCents: 4_531_000,
      receivableCents: 800_000,
      payableCents: 4_260_000,
    })
  })

  it('julho fecha negativo e setembro só tem pendentes', () => {
    expect(calcularMetricas(doMes('2026-07'))).toMatchObject({ balanceCents: -980_000, receivableCents: 0, payableCents: 0 })
    expect(calcularMetricas(doMes('2026-09'))).toEqual({
      incomeCents: 0,
      expensesCents: 0,
      balanceCents: 0,
      receivableCents: 800_000,
      payableCents: 770_000,
    })
  })

  it('cancelado não entra em nenhum total; pendente só em "a receber" e "a pagar"', () => {
    const [cancelado] = db.transacoes.listar().filter((linha) => linha.status === 'cancelado')

    const zeros = { incomeCents: 0, expensesCents: 0, balanceCents: 0, receivableCents: 0, payableCents: 0 }
    expect(calcularMetricas([cancelado])).toEqual(zeros)
    expect(calcularMetricas([])).toEqual(zeros)
  })

  it('normalizar tira acento e caixa', () => {
    expect(normalizar('Doação — Instituto HORIZONTE')).toBe('doacao — instituto horizonte')
  })
})
