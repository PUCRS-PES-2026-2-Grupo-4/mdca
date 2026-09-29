import { queryOptions } from '@tanstack/react-query'
import { simularLatencia } from '../lancamentos/mock-db.ts'
import { lerOrcamentos } from './mock-db.ts'
import type { Orcamento } from './types.ts'

// Futuro: GET /financeiro/orcamentos
export async function listarOrcamentos(): Promise<Orcamento[]> {
  await simularLatencia()

  return lerOrcamentos()
}

export function orcamentosQueryOptions() {
  return queryOptions({
    queryKey: ['financeiro', 'orcamentos'] as const,
    queryFn: listarOrcamentos,
  })
}
