import { queryOptions } from '@tanstack/react-query'
import type { Financiador } from './types.ts'
//import { isoParaBR } from '../../../../lib/format.ts'

export async function lerFinanciadores(): Promise<Financiador[]> {
    const headers:Headers = new Headers()
    headers.set('Accept', 'application/json')
    const request: RequestInfo = new Request(
        'http://localhost:8081/financiadores/',
        {
            method: 'GET',
            headers: headers
        }
    )
    return fetch(request).then(async res => {
        if (!res.ok) {
            // tenta ler a mensagem que o back mandou; se não vier JSON, usa o status
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.message ?? `Erro ao listar financiadores (${res.status})`)
        }
        return res.json()
    }).then(res => {return res as Financiador[]})
    // /* GS: Não faço ideia se é a maneira padrão de fazer conversão, mas é funcional e necessita de ponto e vírgula então gostei*/
    // .then(res => res.map((pro => {pro.dataFim = isoParaBR(pro.data_fim); pro.dataInicio = isoParaBR(pro.data_inicio); pro.financiadorCnpj = pro.financiador_cnpj; return pro})))
}

export function financiadoresQueryOptions(/* Aqui vão os filtros quando tiver*/) {
  return queryOptions({
    queryKey: ['gerencia', 'projetos', 'financiadores'] as const,
    queryFn: lerFinanciadores,
  })
}