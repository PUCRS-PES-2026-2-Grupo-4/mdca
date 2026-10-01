import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { LookupDto } from '../contrato.ts'
import { paraReferencia } from './adaptar-referencia.ts'
import { VALIDADE_DAS_REFERENCIAS, type Referencia } from './types.ts'

/** GET /partners — doadores e parceiros. */
export async function listarParceiros(signal?: AbortSignal): Promise<Referencia[]> {
  const itens = await api.get<LookupDto[]>('/financeiro/partners', { signal })

  return itens.map(paraReferencia)
}

export function parceirosQueryOptions() {
  return queryOptions({
    queryKey: ['financeiro', 'referencias', 'parceiros'] as const,
    queryFn: ({ signal }) => listarParceiros(signal),
    staleTime: VALIDADE_DAS_REFERENCIAS,
  })
}
