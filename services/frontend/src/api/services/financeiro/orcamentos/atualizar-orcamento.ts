import { api } from '../../../client/index.ts'
import type { BudgetDto } from '../contrato.ts'
import { paraBudgetInput, paraOrcamento } from './adaptar-orcamento.ts'
import type { NovoOrcamento, Orcamento } from './types.ts'

/** PUT /budgets/{id} */
export async function atualizarOrcamento(id: number, dados: NovoOrcamento): Promise<Orcamento> {
  return paraOrcamento(await api.put<BudgetDto>(`/financeiro/budgets/${id}`, paraBudgetInput(dados)))
}
