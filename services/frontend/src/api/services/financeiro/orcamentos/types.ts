export type Orcamento = {
  id: number
  projetoId: number
  /** Nome do projeto. */
  title: string
  budgetAmount: number
  period: string
  realizedAmount: number
  plannedAmount: number
  availableAmount: number
  revenues: number
  expenses: number
  balance: number
  hasWarning?: boolean
}

export type NovoOrcamento = {
  projetoId: number
  valorTotal: number
  periodo: string
}
