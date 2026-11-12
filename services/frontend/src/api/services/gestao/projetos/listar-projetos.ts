import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { FiltrosProjeto, Projeto } from './types.ts'

/** Data local em ISO (yyyy-mm-dd), sem passar por UTC. */
function dataIso(data: Date): string {
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')

  return `${data.getFullYear()}-${mes}-${dia}`
}

/** Filtros como query string: listas vão separadas por vírgula e vazios ficam de fora. */
export function paraQuery(filtros: FiltrosProjeto) {
  return {
    nome: filtros.nome?.trim(),
    tipo: filtros.tipo,
    financiadorCnpj: filtros.financiadorCnpj,
    periodo: filtros.periodo ? dataIso(filtros.periodo) : undefined,
  }
}

/** GET /projetos/ — lista simples, filtrada no servidor. */
export function lerProjetos(filtros: FiltrosProjeto = {}): Promise<Projeto[]> {
  return api.get<Projeto[]>('/gestao/projetos/', { query: paraQuery(filtros) })
}

export function projetosQueryOptions(filtros: FiltrosProjeto = {}) {
  const query = paraQuery(filtros)

  return queryOptions({
    queryKey: ['gestao', 'projetos', query] as const,
    queryFn: () => lerProjetos(filtros),
    placeholderData: keepPreviousData,
  })
}
