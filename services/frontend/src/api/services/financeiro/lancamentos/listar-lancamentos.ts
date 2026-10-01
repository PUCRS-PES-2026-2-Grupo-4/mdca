import { queryOptions } from '@tanstack/react-query'
import { lerLancamentos, simularLatencia } from './mock-db.ts'
import type { FiltrosLancamentos, Lancamento } from './types.ts'

// Futuro: GET /financeiro/lancamentos
function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export async function listarLancamentos(filtros: FiltrosLancamentos = {}): Promise<Lancamento[]> {
  await simularLatencia()
  const busca = filtros.busca ? normalizar(filtros.busca) : ''

  return lerLancamentos()
    .filter((lancamento) => !filtros.mes || lancamento.data.startsWith(filtros.mes))
    .filter((lancamento) => !busca || normalizar(lancamento.descricao).includes(busca))
    .filter((lancamento) => !filtros.tipos?.length || filtros.tipos.includes(lancamento.tipo))
    .filter((lancamento) => !filtros.status?.length || filtros.status.includes(lancamento.status))
    .filter((lancamento) => !filtros.categoriaIds?.length || filtros.categoriaIds.includes(lancamento.categoriaId))
    .filter((lancamento) => !filtros.projetoIds?.length || filtros.projetoIds.includes(lancamento.projetoId))
    .sort((a, b) => b.data.localeCompare(a.data))
}

export function lancamentosQueryOptions(filtros: FiltrosLancamentos = {}) {
  return queryOptions({
    queryKey: ['financeiro', 'lancamentos', filtros] as const,
    queryFn: () => listarLancamentos(filtros),
  })
}
