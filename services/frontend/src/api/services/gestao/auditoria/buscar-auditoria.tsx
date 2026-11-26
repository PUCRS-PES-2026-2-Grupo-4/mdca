import { queryOptions } from '@tanstack/react-query'

import { api } from '../../../client/index.ts'
import type { FiltrosDeAuditoria, RespostaDaApi, RespostaDeAuditoria } from './types.ts'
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

function converter({ entries, count, totals }: RespostaDaApi): RespostaDeAuditoria {
  return {
    total: count,
    totaisPorAcao: totals,
    registros: entries.map((item) => ({
      id: String(item.id),
      quando: item.at,
      usuario: { nome: item.user.name, email: item.user.email },
      acao: item.action,
      entidade: {
        tipo: item.entity.type,
        rotulo: item.entity.label,
        id: String(item.entity.id),
        descricao: item.entity.description,
        excluido: item.entity.deleted,
      },
      motivo: item.reason,
      mudancas: item.changes.map(({ field, label, from, to }) => ({ campo: field, rotulo: label, de: from, para: to })),
    })),
  }
}

export async function buscarAuditoria(filtros: FiltrosDeAuditoria): Promise<RespostaDeAuditoria> {
  const resposta = await api.get<RespostaDaApi>('/gestao/audit-log/search', { query: montarQuery(filtros) })

  return converter(resposta)
}

/**
 * A chave começa com `['gestao', 'auditoria']` para que `invalidarGestao` também
 * atualize o histórico depois de qualquer alteração.
 */
export function auditoriaQueryOptions(filtros: FiltrosDeAuditoria) {
  return queryOptions({
    queryKey: ['gestao', 'auditoria', filtros] as const,
    queryFn: () => buscarAuditoria(filtros),
  })
}