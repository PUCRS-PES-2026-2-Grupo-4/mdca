import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { FiltrosProjeto, Projeto} from './types.ts'
import { useDeferredValue } from 'react'
//import { isoParaBR } from '../../../../lib/format.ts'

export function buildQueryString(params: Record<string, unknown>): string {
  const searchParams = new URLSearchParams()
  console.log("OIOI",params)
  for (const [key, value] of Object.entries(params)) {
    // Ignora nulos, indefinidos ou strings vazias
    if (value === null || value === undefined || value === '') {
        continue
    }

    // Se for array, separa com vírgula
    if (Array.isArray(value)) {
        var str: string = ''
        value.forEach((item) => {
        if (item !== null && item !== undefined && item !== '') {
            if (str === '') str = str.concat(String(item))
            else str = str.concat(','+String(item))
        }
        })
        if (str !== '') searchParams.append(key, str)
        continue
    }

    // Se for data, formata apenas como YYYY-MM-DD
    if (value instanceof Date) {
        searchParams.set(key, value.toISOString().split('T')[0])
        continue
    }

    // Valores primitivos (string, number, boolean)
    searchParams.set(key, String(value))
  }
  const query = searchParams.toString()
  console.log(query)
  return query ? `?${query}` : ''
}

export async function lerProjetos(filtro : FiltrosProjeto): Promise<Projeto[]> {
    const headers:Headers = new Headers()
    headers.set('Accept', 'application/json')
    const request: RequestInfo = new Request(
        'http://localhost:8081/projetos'+buildQueryString(filtro),
        {
            method: 'GET',
            headers: headers,
        }
    )
    return fetch(request).then(async res => {
        if (!res.ok) {
            // tenta ler a mensagem que o back mandou; se não vier JSON, usa o status
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.message ?? `Erro ao listar projetos (${res.status})`)
        }
        return res.json()
    }).then(res => {return res as Projeto[]})
    // /* GS: Não faço ideia se é a maneira padrão de fazer conversão, mas é funcional e necessita de ponto e vírgula então gostei*/
    // .then(res => res.map((pro => {pro.dataFim = isoParaBR(pro.data_fim); pro.dataInicio = isoParaBR(pro.data_inicio); pro.financiadorCnpj = pro.financiador_cnpj; return pro})))
}

export function projetosQueryOptions(filtro : FiltrosProjeto) {
    /* TO-DO: esse useDeferredValue era pra evitar requisições a cada letra digitada, mas não tá funcionando */
    const filtrosAdiados = useDeferredValue(filtro)
    return queryOptions({
        queryKey: ['gerencia', 'projetos',
            {
                nome: filtrosAdiados.nome,
                periodo: filtrosAdiados.periodo,
                tipo: filtrosAdiados.tipo,
                financiador: filtrosAdiados.financiadorCnpj
            }] as const,
        queryFn: () => lerProjetos(filtro),
        placeholderData: keepPreviousData
    })
}