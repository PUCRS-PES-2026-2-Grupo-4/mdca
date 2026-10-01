import { api } from '../../../client/index.ts'
import type { BudgetDto } from '../contrato.ts'
import { paraBudgetInput, paraOrcamento } from './adaptar-orcamento.ts'
import type { NovoOrcamento, Orcamento } from './types.ts'

/** POST /budgets — um projeto só pode ter um orçamento por período (`409` se já existe). */
export async function criarOrcamento(dados: NovoOrcamento): Promise<Orcamento> {
  return paraOrcamento(await api.post<BudgetDto>('/financeiro/budgets', paraBudgetInput(dados)))
}
