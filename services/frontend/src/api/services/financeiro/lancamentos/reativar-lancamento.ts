import { api } from '../../../client/index.ts'
import type { TransactionDetailDto } from '../contrato.ts'
import { paraLancamento } from './adaptar-lancamento.ts'
import type { Lancamento } from './types.ts'

/** DELETE /transactions/{id}/cancellation — volta o lançamento para pendente. */
export async function reativarLancamento(id: number): Promise<Lancamento> {
  const reativado = await api.delete<TransactionDetailDto>(`/financeiro/transactions/${id}/cancellation`)

  return paraLancamento(reativado)
}
