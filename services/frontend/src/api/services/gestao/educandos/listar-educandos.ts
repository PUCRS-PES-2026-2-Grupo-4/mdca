import { queryOptions } from '@tanstack/react-query'
import type { Educando } from './types.ts'
import { isoParaBR } from '../../../../lib/format.ts'

export async function lerEducandos(): Promise<Educando[]> {
  const headers: Headers = new Headers()
    headers.set('Accept', 'application/json')
    const request: RequestInfo = new Request(
        'http://localhost:8081/educandos/',
        {
            method: 'GET',
            headers: headers
        }
    )
    return fetch(request).then(async res => {
        if (!res.ok) {
            // tenta ler a mensagem que o back mandou; se não vier JSON, usa o status
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.message ?? `Erro ao listar educandos (${res.status})`)
        }
        return res.json()
    })
    .then(res => {return res as Educando[]})
    .then(res => res.map((edu => {edu.nascimento = edu.nascimento ? isoParaBR(edu.nascimento) : undefined;edu.identidadeEmissao = edu.identidadeEmissao ? isoParaBR(edu.identidadeEmissao) : undefined;return edu
    })))
}

export function educandosQueryOptions() {
  return queryOptions({
    queryKey: ['gerencia', 'educandos'] as const,
    queryFn: lerEducandos
    })
}