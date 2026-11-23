import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { PartnerPageResponseDto } from '../contrato.ts'
import { paraParceiro } from './adaptar-parceiro.ts'
import type { Parceiro } from './types.ts'

/**
 * GET /pages/parceiros — os parceiros com total, histórico e contribuições por mês,
 * calculados pelo backend sobre os lançamentos.
 */
export async function listarParceirosDaPagina(signal?: AbortSignal): Promise<Parceiro[]> {
  const resposta = await api.get<PartnerPageResponseDto>('/financeiro/pages/parceiros', { signal })

  return resposta.partners.map(paraParceiro)
}

export function parceirosDaPaginaQueryOptions() {
  return queryOptions({
    queryKey: ['financeiro', 'parceiros'] as const,
    queryFn: ({ signal }) => listarParceirosDaPagina(signal),
  })
}
