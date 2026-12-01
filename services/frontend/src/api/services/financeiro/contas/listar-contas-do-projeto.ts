import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { AccountDto } from '../contrato.ts'
import { paraConta } from './adaptar-conta.ts'
import type { Conta } from './types.ts'

/** GET /projects/{projectId}/accounts — as contas de um projeto, com banco, agência e número. */
export async function listarContasDoProjeto(projetoId: number, signal?: AbortSignal): Promise<Conta[]> {
  const itens = await api.get<AccountDto[]>(`/financeiro/projects/${projetoId}/accounts`, { signal })

  return itens.map(paraConta)
}

export function contasDoProjetoQueryOptions(projetoId: number) {
  return queryOptions({
    queryKey: ['financeiro', 'contas', projetoId] as const,
    queryFn: ({ signal }) => listarContasDoProjeto(projetoId, signal),
  })
}
