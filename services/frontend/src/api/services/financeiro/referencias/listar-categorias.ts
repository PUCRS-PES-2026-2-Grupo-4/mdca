import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { CategoryDto } from '../contrato.ts'
import { paraCategoria } from './adaptar-referencia.ts'
import { VALIDADE_DAS_REFERENCIAS, type Categoria } from './types.ts'

/** GET /categories — categorias de receita e de despesa. */
export async function listarCategorias(signal?: AbortSignal): Promise<Categoria[]> {
  const itens = await api.get<CategoryDto[]>('/financeiro/categories', { signal })

  return itens.map(paraCategoria)
}

export function categoriasQueryOptions() {
  return queryOptions({
    queryKey: ['financeiro', 'referencias', 'categorias'] as const,
    queryFn: ({ signal }) => listarCategorias(signal),
    staleTime: VALIDADE_DAS_REFERENCIAS,
  })
}
