import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { Funcionario } from './types.ts'

/** GET /funcionarios/ — lista simples, em ordem de nome. */
export function lerEquipe(): Promise<Funcionario[]> {
  return api.get<Funcionario[]>('/gestao/funcionarios/')
}

export function equipeQueryOptions() {
  return queryOptions({
    queryKey: ['gestao', 'equipe'] as const,
    queryFn: lerEquipe,
  })
}
