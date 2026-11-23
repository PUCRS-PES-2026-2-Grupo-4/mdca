import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { Atividade } from './types.ts'

/** GET /atividades/ — lista simples, da mais recente para a mais antiga. */
export function lerAtividades(): Promise<Atividade[]> {
  return api.get<Atividade[]>('/gestao/atividades/')
}

export function atividadesQueryOptions() {
  return queryOptions({
    queryKey: ['gestao', 'atividades'] as const,
    queryFn: lerAtividades,
  })
}
