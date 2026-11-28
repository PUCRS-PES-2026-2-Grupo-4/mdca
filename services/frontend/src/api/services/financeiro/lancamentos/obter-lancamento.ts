import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { TransactionDetailDto } from '../contrato.ts'
import { paraLancamento } from './adaptar-lancamento.ts'
import type { Lancamento } from './types.ts'

/** GET /transactions/{id} */
export async function obterLancamento(id: number, signal?: AbortSignal): Promise<Lancamento> {
  const lancamento = await api.get<TransactionDetailDto>(`/financeiro/transactions/${id}`, { signal })

  return paraLancamento(lancamento)
}

/**
 * Busca de novo ao abrir o detalhe, em vez de reaproveitar a lista: os links dos anexos
 * são assinados e expiram em 1 h, e a lista pode estar aberta há mais tempo.
 */
export function lancamentoQueryOptions(id: number) {
  return queryOptions({
    queryKey: ['financeiro', 'lancamentos', 'detalhe', id] as const,
    queryFn: ({ signal }) => obterLancamento(id, signal),
  })
}
