import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { AccountLookupDto } from '../contrato.ts'
import { paraContaDeReferencia } from './adaptar-referencia.ts'
import { VALIDADE_DAS_REFERENCIAS, type ContaDeReferencia } from './types.ts'

/** GET /accounts — contas e caixas, cada uma com o seu projeto. */
export async function listarContas(signal?: AbortSignal): Promise<ContaDeReferencia[]> {
  const itens = await api.get<AccountLookupDto[]>('/financeiro/accounts', { signal })

  return itens.map(paraContaDeReferencia)
}

export function contasQueryOptions() {
  return queryOptions({
    queryKey: ['financeiro', 'referencias', 'contas'] as const,
    queryFn: ({ signal }) => listarContas(signal),
    staleTime: VALIDADE_DAS_REFERENCIAS,
  })
}
