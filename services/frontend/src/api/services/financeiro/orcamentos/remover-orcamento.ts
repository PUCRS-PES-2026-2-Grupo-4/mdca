import { api } from '../../../client/index.ts'

/** DELETE /budgets/{id} */
export async function removerOrcamento(id: number): Promise<void> {
  await api.delete(`/financeiro/budgets/${id}`)
}
