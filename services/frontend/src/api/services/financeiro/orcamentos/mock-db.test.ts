import { describe, expect, it } from 'vitest'
import { apagarOrcamento, inserirOrcamento, lerOrcamentos, substituirOrcamento } from './mock-db.ts'
import type { Orcamento } from './types.ts'

/** Cópia literal do array que o mock antigo guardava: a ponte tem que devolver o mesmo. */
const ANTES_DO_MOCK_SERVER: Orcamento[] = [
  { id: 1, projetoId: 1, title: 'Reforço Escolar', budgetAmount: 50000, period: 'Mensal', realizedAmount: 0, plannedAmount: 10100, availableAmount: 50000, revenues: 48000, expenses: 0, balance: 48000 },
  { id: 2, projetoId: 2, title: 'Futsal Comunitário', budgetAmount: 30000, period: 'Mensal', realizedAmount: 0, plannedAmount: 3200, availableAmount: 30000, revenues: 42000, expenses: 0, balance: 42000 },
  { id: 3, projetoId: 3, title: 'Inclusão Digital', budgetAmount: 40000, period: 'Mensal', realizedAmount: 37000, plannedAmount: 0, availableAmount: 3000, revenues: 30000, expenses: 37000, balance: -7000, hasWarning: true },
  { id: 4, projetoId: 4, title: 'Saúde em Movimento', budgetAmount: 25000, period: 'Mensal', realizedAmount: 0, plannedAmount: 0, availableAmount: 25000, revenues: 0, expenses: 0, balance: 0 },
]

describe('ponte dos orçamentos com o banco do mock server', () => {
  it('devolve exatamente os orçamentos do mock antigo', () => {
    expect(lerOrcamentos()).toEqual(ANTES_DO_MOCK_SERVER)
  })

  it('cria um orçamento zerado no fim da lista', () => {
    const criado = inserirOrcamento({ projetoId: 5, valorTotal: 12000, periodo: 'Anual' })

    expect(criado).toEqual({
      id: 5,
      projetoId: 5,
      title: 'Geral',
      budgetAmount: 12000,
      period: 'Anual',
      realizedAmount: 0,
      plannedAmount: 0,
      availableAmount: 12000,
      revenues: 0,
      expenses: 0,
      balance: 0,
    })
    expect(lerOrcamentos().at(-1)).toEqual(criado)
  })

  it('edita mantendo os agregados e recalculando o disponível', () => {
    const editado = substituirOrcamento(3, { projetoId: 3, valorTotal: 50000, periodo: 'Semestral' })

    expect(editado).toMatchObject({
      budgetAmount: 50000,
      period: 'Semestral',
      realizedAmount: 37000,
      availableAmount: 13000,
      hasWarning: true,
    })
  })

  it('remove o orçamento e acusa o que não existe', () => {
    apagarOrcamento(4)

    expect(lerOrcamentos().map((orcamento) => orcamento.id)).toEqual([1, 2, 3])
    expect(() => substituirOrcamento(99, { projetoId: 5, valorTotal: 1, periodo: 'Mensal' })).toThrow('não encontrado')
  })
})
