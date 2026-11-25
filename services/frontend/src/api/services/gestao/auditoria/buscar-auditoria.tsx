import { queryOptions } from '@tanstack/react-query'

import { api } from '../../../client/index.ts'
import type { FiltrosDeAuditoria, RespostaDeAuditoria } from './types.ts'

function montarQuery({ acoes, tipos, busca, entidadeId, de, ate }: FiltrosDeAuditoria) {
  const query: Record<string, string> = {}

  if (acoes.length > 0) query.action = acoes.join(',')
  if (tipos.length > 0) query.entityType = tipos.join(',')
  if (busca) query.search = busca
  if (entidadeId) query.entityId = entidadeId
  if (de) query.from = de
  if (ate) query.to = ate

  return query
}

export function buscarAuditoria(filtros: FiltrosDeAuditoria) {
  return api.get<RespostaDeAuditoria>('/gestao/audit-log/search', { query: montarQuery(filtros) })
}

export function auditoriaQueryOptions(filtros: FiltrosDeAuditoria) {
  return queryOptions({
    queryKey: ['gestao', 'auditoria', filtros] as const,
    queryFn: () => buscarAuditoria(filtros),
  })
}