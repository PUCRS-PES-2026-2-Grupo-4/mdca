export type Orcamento = {
  id: number
  /** Nome do projeto; casa com `PROJETOS` dos lançamentos. */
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
  projeto: string
  valorTotal: number
  periodo: string
}
