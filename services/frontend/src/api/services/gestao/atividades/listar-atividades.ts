import { queryOptions } from '@tanstack/react-query'
import type { Atividade } from './types.ts'

export async function lerAtividades(): Promise<Atividade[]> {
    const headers: Headers = new Headers()
    headers.set('Accept', 'application/json')
    const request: RequestInfo = new Request(
        'http://localhost:8081/atividades/search',
        {
            method: 'GET',
            headers: headers
        }
    )
    return fetch(request).then(async res => {
        if (!res.ok) {
            // tenta ler a mensagem que o back mandou; se não vier JSON, usa o status
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.error ?? detalhe?.message ?? `Erro ao listar atividades (${res.status})`)
        }
        return res.json()
    }).then(res => { return res.atividades as Atividade[] })
}

export function atividadesQueryOptions(/* Aqui vão os filtros quando tiver*/) {
    return queryOptions({
        queryKey: ['gerencia', 'atividades'] as const,
        queryFn: lerAtividades,
    })
}