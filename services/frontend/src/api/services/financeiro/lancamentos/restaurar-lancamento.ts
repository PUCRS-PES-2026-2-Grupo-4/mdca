import { api } from '../../../client/index.ts'
import type { TransactionDetailDto } from '../contrato.ts'
import { paraLancamento } from './adaptar-lancamento.ts'
import type { Lancamento } from './types.ts'

/** POST /transactions/{id}/restoration — desfaz a exclusão: o lançamento volta como estava. */
export async function restaurarLancamento(id: number): Promise<Lancamento> {
  const restaurado = await api.post<TransactionDetailDto>(`/financeiro/transactions/${id}/restoration`)

  return paraLancamento(restaurado)
}
