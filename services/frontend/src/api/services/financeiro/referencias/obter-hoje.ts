import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import { paraDataIso } from '../adaptadores.ts'
import type { TodayDto } from '../contrato.ts'
import { VALIDADE_DAS_REFERENCIAS } from './types.ts'

/**
 * GET /today — a data de hoje segundo o backend, em ISO (`aaaa-mm-dd`).
 * "Hoje", "atrasado" e o mês que as telas abrem não podem depender do relógio de cada navegador.
 */
export async function obterHoje(signal?: AbortSignal): Promise<string> {
  const resposta = await api.get<TodayDto>('/financeiro/today', { signal })

  return paraDataIso(resposta.today)
}

export function hojeQueryOptions() {
  return queryOptions({
    queryKey: ['financeiro', 'referencias', 'hoje'] as const,
    queryFn: ({ signal }) => obterHoje(signal),
    staleTime: VALIDADE_DAS_REFERENCIAS,
  })
}
