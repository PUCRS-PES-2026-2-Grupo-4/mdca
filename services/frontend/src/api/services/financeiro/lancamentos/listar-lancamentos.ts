import { queryOptions } from '@tanstack/react-query'
import { lerLancamentos, simularLatencia } from './mock-db.ts'
import type { FiltrosLancamentos, Lancamento } from './types.ts'

// Futuro: GET /financeiro/lancamentos
export async function listarLancamentos(filtros: FiltrosLancamentos = {}): Promise<Lancamento[]> {
  await simularLatencia()

  return lerLancamentos()
    .filter((lancamento) => !filtros.tipos?.length || filtros.tipos.includes(lancamento.tipo))
    .filter((lancamento) => !filtros.status?.length || filtros.status.includes(lancamento.status))
    .filter((lancamento) => !filtros.categorias?.length || filtros.categorias.includes(lancamento.categoria))
    .filter((lancamento) => !filtros.projetos?.length || filtros.projetos.includes(lancamento.projeto))
    .sort((a, b) => b.data.localeCompare(a.data))
}

export function lancamentosQueryOptions(filtros: FiltrosLancamentos = {}) {
  return queryOptions({
    queryKey: ['financeiro', 'lancamentos', filtros] as const,
    queryFn: () => listarLancamentos(filtros),
  })
}
