import { api } from '../../../client/index.ts'
import type { TransactionDetailDto } from '../contrato.ts'
import { paraLancamento } from './adaptar-lancamento.ts'
import type { Lancamento } from './types.ts'

/**
 * O financial-service ainda exclui de vez (a exclusão reversível é a próxima etapa do backend):
 * sem a rota de restaurar, a tela não oferece "Restaurar". O mock server já implementa as duas.
 */
export const RESTAURACAO_DISPONIVEL = import.meta.env.VITE_API_MOCK === '1'

/** POST /transactions/{id}/restoration — desfaz a exclusão: o lançamento volta como estava. */
export async function restaurarLancamento(id: number): Promise<Lancamento> {
  const restaurado = await api.post<TransactionDetailDto>(`/financeiro/transactions/${id}/restoration`)

  return paraLancamento(restaurado)
}
