import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { LookupDto } from '../contrato.ts'
import { paraReferencia } from './adaptar-referencia.ts'
import { VALIDADE_DAS_REFERENCIAS, type Referencia } from './types.ts'

/** GET /projects — projetos, com o nome já resolvido pelo financial-service. */
export async function listarProjetos(signal?: AbortSignal): Promise<Referencia[]> {
  const itens = await api.get<LookupDto[]>('/financeiro/projects', { signal })

  return itens.map(paraReferencia)
}

export function projetosQueryOptions() {
  return queryOptions({
    queryKey: ['financeiro', 'referencias', 'projetos'] as const,
    queryFn: ({ signal }) => listarProjetos(signal),
    staleTime: VALIDADE_DAS_REFERENCIAS,
  })
}
