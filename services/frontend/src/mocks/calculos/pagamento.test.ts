import { describe, expect, it } from 'vitest'
import { db } from '../db.ts'
import type { LinhaTransacao } from '../semente.ts'
import { registrarPagamento } from './pagamento.ts'

const pendente = (id: number) => db.transacoes.obter(id) as LinhaTransacao

describe('registrar pagamento', () => {
  it('planejado avulso vira saída paga na data do pagamento e a pendência é consumida', () => {
    const oficina = pendente(78)
    const { paga, pendente: restante } = registrarPagamento(oficina, '2026-08-25')

    expect(paga).toEqual({ ...oficina, id: undefined, type: 'saida', status: 'pago', date: '2026-08-25' })
    expect('id' in paga).toBe(false)
    expect(restante).toBeNull()
  })

  it('entrada continua entrada', () => {
    expect(registrarPagamento(pendente(77), '2026-08-25').paga).toMatchObject({ type: 'entrada', status: 'pago' })
  })

  it('recorrente mensal passa para o mesmo dia do mês seguinte', () => {
    const folha = pendente(79)
    const { paga, pendente: restante } = registrarPagamento(folha, '2026-08-25')

    expect(paga).toMatchObject({ status: 'pago', date: '2026-08-25', amountCents: 3_200_000 })
    expect(restante).toEqual({ date: '2026-09-05', recurrence: folha.recurrence })
  })

  it('semanal e quinzenal andam 7 e 14 dias', () => {
    const base = pendente(79)
    const com = (frequency: 'semanal' | 'quinzenal') =>
      registrarPagamento({ ...base, recurrence: { frequency, end: { mode: 'nunca' } } }, '2026-08-25').pendente?.date

    expect(com('semanal')).toBe('2026-08-12')
    expect(com('quinzenal')).toBe('2026-08-19')
  })

  it('a recorrência que acaba consome a pendência', () => {
    const base = pendente(79)
    const ateAgosto = { ...base, recurrence: { frequency: 'mensal' as const, end: { mode: 'data' as const, value: '2026-08-31' } } }
    const ultima = { ...base, recurrence: { frequency: 'mensal' as const, end: { mode: 'ocorrencias' as const, value: '1' } } }
    const tres = { ...base, recurrence: { frequency: 'mensal' as const, end: { mode: 'ocorrencias' as const, value: '3' } } }

    expect(registrarPagamento(ateAgosto, '2026-08-25').pendente).toBeNull()
    expect(registrarPagamento(ultima, '2026-08-25').pendente).toBeNull()
    expect(registrarPagamento(tres, '2026-08-25').pendente).toEqual({
      date: '2026-09-05',
      recurrence: { frequency: 'mensal', end: { mode: 'ocorrencias', value: '2' } },
    })
  })
})
