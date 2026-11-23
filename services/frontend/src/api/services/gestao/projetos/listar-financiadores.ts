import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { Financiador } from './types.ts'

/** GET /financiadores/ */
export function lerFinanciadores(): Promise<Financiador[]> {
  return api.get<Financiador[]>('/gestao/financiadores/')
}

export function financiadoresQueryOptions() {
  return queryOptions({
    queryKey: ['gestao', 'financiadores'] as const,
    queryFn: lerFinanciadores,
  })
}
