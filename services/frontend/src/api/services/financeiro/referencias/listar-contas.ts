import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { LookupDto } from '../contrato.ts'
import { paraReferencia } from './adaptar-referencia.ts'
import { VALIDADE_DAS_REFERENCIAS, type Referencia } from './types.ts'

/** GET /accounts — contas e caixas. */
export async function listarContas(signal?: AbortSignal): Promise<Referencia[]> {
  const itens = await api.get<LookupDto[]>('/financeiro/accounts', { signal })

  return itens.map(paraReferencia)
}

export function contasQueryOptions() {
  return queryOptions({
    queryKey: ['financeiro', 'referencias', 'contas'] as const,
    queryFn: ({ signal }) => listarContas(signal),
    staleTime: VALIDADE_DAS_REFERENCIAS,
  })
}
