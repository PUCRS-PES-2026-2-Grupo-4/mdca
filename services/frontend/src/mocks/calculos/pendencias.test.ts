import { describe, expect, it } from 'vitest'
import { db } from '../db.ts'
import { calcularPendencias, type EscopoDePendencias, type PeriodoDePendencias } from './pendencias.ts'

const HOJE = '2026-08-25'
const TUDO: EscopoDePendencias = { projectIds: [], types: [], categoryIds: [] }

function pendencias(periodo: PeriodoDePendencias, escopo: Partial<EscopoDePendencias> = {}) {
  return calcularPendencias(db.transacoes.listar(), { ...TUDO, ...escopo }, periodo, HOJE)
}

describe('pendências', () => {
  it('30 dias da semente: atrasadas primeiro, depois por vencimento', () => {
    const resultado = pendencias('30d')

    expect(resultado.total).toBe(7)
    expect(resultado.groups.map((grupo) => grupo.key)).toEqual([
      'atrasadas',
      '2026-08-26',
      '2026-08-28',
      '2026-08-30',
      '2026-09-01',
      '2026-09-05',
    ])
    expect(resultado.groups[0].items.map((linha) => linha.id)).toEqual([79, 77])
    expect(resultado).toMatchObject({
      currentBalanceCents: 3_551_000,
      receivableCents: 1_600_000,
      payableCents: 4_580_000,
      projectedBalance30dCents: 452_000,
    })
  })

  it('o período recorta lista, total, a receber e a pagar', () => {
    expect(pendencias('atrasadas')).toMatchObject({ total: 2, receivableCents: 800_000, payableCents: 3_200_000 })
    expect(pendencias('hoje')).toMatchObject({ total: 0, groups: [], receivableCents: 0, payableCents: 0 })
    expect(pendencias('7d')).toMatchObject({ total: 6, receivableCents: 800_000, payableCents: 4_580_000 })
    expect(pendencias('todas')).toMatchObject({ total: 8, receivableCents: 1_600_000, payableCents: 5_030_000 })
  })

  it('o período não mexe no saldo atual, no projetado nem no gráfico', () => {
    const base = pendencias('30d')

    for (const periodo of ['atrasadas', 'hoje', '7d', 'todas'] as const) {
      const resultado = pendencias(periodo)
      expect(resultado.currentBalanceCents).toBe(base.currentBalanceCents)
      expect(resultado.projectedBalance30dCents).toBe(base.projectedBalance30dCents)
      expect(resultado.projection).toEqual(base.projection)
    }
  })

  it('o gráfico tem cinco marcos; "hoje" é o saldo pago e "+30d" é o projetado', () => {
    expect(pendencias('30d').projection).toEqual([
      { milestone: 'atrasadas', balanceCents: 1_151_000 },
      { milestone: 'hoje', balanceCents: 3_551_000 },
      { milestone: '+7d', balanceCents: 2_291_000 },
      { milestone: '+14d', balanceCents: 11_000 },
      { milestone: '+30d', balanceCents: 452_000 },
    ])
  })

  it('o projeto recorta tudo, inclusive o saldo e o gráfico', () => {
    const reforco = pendencias('todas', { projectIds: [1] })

    expect(reforco.total).toBe(3)
    expect(reforco.groups.flatMap((grupo) => grupo.items).every((linha) => linha.projectId === 1)).toBe(true)
    expect(reforco).toMatchObject({ currentBalanceCents: 7_300_000, receivableCents: 800_000, payableCents: 1_010_000 })
    expect(reforco.projection.at(-1)).toEqual({ milestone: '+30d', balanceCents: 9_040_000 })
  })

  it('tipo e categoria também são escopo', () => {
    expect(pendencias('30d', { types: ['entrada'] })).toMatchObject({ total: 2, payableCents: 0 })
    expect(pendencias('30d', { categoryIds: [6] }).groups.flatMap((grupo) => grupo.items).map((linha) => linha.id)).toEqual([79])
  })

  it('só pendente entra na lista: pago e cancelado ficam de fora', () => {
    const status = pendencias('todas').groups.flatMap((grupo) => grupo.items).map((linha) => linha.status)

    expect(new Set(status)).toEqual(new Set(['pendente']))
  })
})
