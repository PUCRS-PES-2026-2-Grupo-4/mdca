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
        '127.0.0.1:8081',
        {
            method: 'GET',
            headers: headers
        }
    )
    var a = fetch(request).then(res => res.json()).then(res => print())
    return fetch(request).then(res => res.json()).then(res => {return res as Projeto[]})
}