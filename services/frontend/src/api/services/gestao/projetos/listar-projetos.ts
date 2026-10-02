import { queryOptions } from '@tanstack/react-query'
import type { Projeto, NovoProjeto } from './types.ts'

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export async function lerProjetos(): Promise<Projeto[]> {
    const headers:Headers = new Headers()
    headers.set('Accept', 'application/json')
    const request: RequestInfo = new Request(
        'http://localhost:8081/projetos/',
        {
            method: 'GET',
            headers: headers
        }
    )
    var a = fetch(request).then(res => res.json())
    console.log(a)
    return fetch(request).then(res => res.json()).then(res => {return res as Projeto[]})
}

export function projetosQueryOptions() {
  return queryOptions({
    queryKey: ['gerencia', 'projetos'] as const,
    queryFn: lerProjetos,
  })
}