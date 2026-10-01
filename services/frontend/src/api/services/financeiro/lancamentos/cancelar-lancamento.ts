import { api } from '../../../client/index.ts'
import type { TransactionDetailDto } from '../contrato.ts'
import { paraLancamento } from './adaptar-lancamento.ts'
import type { Lancamento } from './types.ts'

/** POST /transactions/{id}/cancellation — o motivo é obrigatório e aparece na lista. */
export async function cancelarLancamento(id: number, motivo: string): Promise<Lancamento> {
  const cancelado = await api.post<TransactionDetailDto>(`/financeiro/transactions/${id}/cancellation`, {
    reason: motivo,
  })

  return paraLancamento(cancelado)
}
