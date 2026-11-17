import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { Educando } from './types.ts'

/** GET /educandos/ — lista simples, em ordem de nome, com responsáveis e projetos. */
export function lerEducandos(): Promise<Educando[]> {
  return api.get<Educando[]>('/gestao/educandos/')
}

export function educandosQueryOptions() {
  return queryOptions({
    queryKey: ['gestao', 'educandos'] as const,
    queryFn: lerEducandos,
  })
}
