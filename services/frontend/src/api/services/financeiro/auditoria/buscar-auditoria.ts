import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { AuditSearchResponseDto } from '../contrato.ts'
import { paraRegistroDeAuditoria } from './adaptar-registro.ts'
import type { BuscaDeAuditoria, FiltrosDeAuditoria } from './types.ts'

/** GET /audit-log/search — o log de auditoria, mais recente primeiro, e a contagem por ação. */
export async function buscarAuditoria(filtros: FiltrosDeAuditoria, signal?: AbortSignal): Promise<BuscaDeAuditoria> {
  const resposta = await api.get<AuditSearchResponseDto>('/financeiro/audit-log/search', {
    query: { action: filtros.acoes, from: filtros.de, to: filtros.ate, search: filtros.busca?.trim() },
    signal,
  })

  return {
    registros: resposta.entries.map(paraRegistroDeAuditoria),
    total: resposta.count,
    totaisPorAcao: resposta.totals,
  }
}

/** Fica sob `['financeiro', …]`: toda escrita no financeiro já invalida o log junto. */
export function auditoriaQueryOptions(filtros: FiltrosDeAuditoria) {
  return queryOptions({
    queryKey: ['financeiro', 'auditoria', filtros] as const,
    queryFn: ({ signal }) => buscarAuditoria(filtros, signal),
    placeholderData: keepPreviousData,
  })
}
