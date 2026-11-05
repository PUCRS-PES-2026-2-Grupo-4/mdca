import { queryOptions } from '@tanstack/react-query'
import type { EquipeBusca, FiltrosEquipe } from './types.ts'

function montarQuery(filtros: FiltrosEquipe): string {
    const params = new URLSearchParams()
    Object.entries(filtros).forEach(([chave, valor]) => {
        if (valor !== undefined && valor !== '') params.set(chave, String(valor))
    })
    const query = params.toString()
    return query ? `?${query}` : ''
}

export async function lerEquipe(filtros: FiltrosEquipe = {}): Promise<EquipeBusca> {
    const headers:Headers = new Headers()
    headers.set('Accept', 'application/json')
    const request: RequestInfo = new Request(
        `http://localhost:8081/equipe/search${montarQuery(filtros)}`,
        {
            method: 'GET',
            headers: headers
        }
    )
    return fetch(request)
    .then(async res => {
        if (!res.ok) {
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.error ?? `Erro ao listar equipe (${res.status})`)
        }
        return res.json()
    })
    .then(res => {return res as EquipeBusca})
}

export function equipeQueryOptions(filtros: FiltrosEquipe = {}) {
  return queryOptions({
    queryKey: [['gestao', 'equipe'] , filtros] as const,
    queryFn: () => lerEquipe(filtros),
  })
}