import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { BudgetSearchResponseDto } from '../contrato.ts'
import { paraOrcamento } from './adaptar-orcamento.ts'
import type { BuscaDeOrcamentos, FiltrosDeOrcamentos } from './types.ts'

/**
 * GET /budgets/search — os orçamentos com realizado, planejado e disponível, que o
 * backend deriva dos lançamentos do mês de referência.
 */
export async function listarOrcamentos(
  filtros: FiltrosDeOrcamentos = {},
  signal?: AbortSignal,
): Promise<BuscaDeOrcamentos> {
  const resposta = await api.get<BudgetSearchResponseDto>('/financeiro/budgets/search', {
    query: { month: filtros.mes },
    signal,
  })

  return { mes: resposta.month, orcamentos: resposta.budgets.map(paraOrcamento) }
}

export function orcamentosQueryOptions(filtros: FiltrosDeOrcamentos = {}) {
  return queryOptions({
    queryKey: ['financeiro', 'orcamentos', filtros] as const,
    queryFn: ({ signal }) => listarOrcamentos(filtros, signal),
  })
}
