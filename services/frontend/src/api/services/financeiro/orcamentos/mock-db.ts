import type { NovoOrcamento, Orcamento } from './types.ts'

/**
 * TEMPORÁRIO: banco em memória enquanto o financial-service não expõe
 * `/financeiro/orcamentos`. Só os arquivos desta pasta conhecem este mock.
 */
const ORCAMENTOS: Orcamento[] = [
  { id: 1, title: 'Reforço Escolar', budgetAmount: 50000, period: 'Mensal', realizedAmount: 0, plannedAmount: 10100, availableAmount: 50000, revenues: 48000, expenses: 0, balance: 48000 },
  { id: 2, title: 'Futsal Comunitário', budgetAmount: 30000, period: 'Mensal', realizedAmount: 0, plannedAmount: 3200, availableAmount: 30000, revenues: 42000, expenses: 0, balance: 42000 },
  { id: 3, title: 'Inclusão Digital', budgetAmount: 40000, period: 'Mensal', realizedAmount: 37000, plannedAmount: 0, availableAmount: 3000, revenues: 30000, expenses: 37000, balance: -7000, hasWarning: true },
  { id: 4, title: 'Saúde em Movimento', budgetAmount: 25000, period: 'Mensal', realizedAmount: 0, plannedAmount: 0, availableAmount: 25000, revenues: 0, expenses: 0, balance: 0 },
]

let sequencia = 4

export function lerOrcamentos(): Orcamento[] {
  return ORCAMENTOS.map((orcamento) => ({ ...orcamento }))
}

export function inserirOrcamento(dados: NovoOrcamento): Orcamento {
  sequencia += 1
  const orcamento: Orcamento = {
    id: sequencia,
    title: dados.projeto,
    budgetAmount: dados.valorTotal,
    period: dados.periodo,
    realizedAmount: 0,
    plannedAmount: 0,
    availableAmount: dados.valorTotal,
    revenues: 0,
    expenses: 0,
    balance: 0,
  }
  ORCAMENTOS.push(orcamento)

  return { ...orcamento }
}

export function substituirOrcamento(id: number, dados: NovoOrcamento): Orcamento {
  const indice = ORCAMENTOS.findIndex((orcamento) => orcamento.id === id)
  if (indice < 0) throw new Error(`Orçamento ${id} não encontrado.`)

  const atual = ORCAMENTOS[indice]
  ORCAMENTOS[indice] = {
    ...atual,
    title: dados.projeto,
    budgetAmount: dados.valorTotal,
    period: dados.periodo,
    availableAmount: dados.valorTotal - atual.realizedAmount,
  }

  return { ...ORCAMENTOS[indice] }
}

export function apagarOrcamento(id: number): void {
  const indice = ORCAMENTOS.findIndex((orcamento) => orcamento.id === id)
  if (indice >= 0) ORCAMENTOS.splice(indice, 1)
}
