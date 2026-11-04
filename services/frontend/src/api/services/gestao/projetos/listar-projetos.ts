import { queryOptions } from '@tanstack/react-query'
import type { Projeto} from './types.ts'
//import { isoParaBR } from '../../../../lib/format.ts'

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
    return fetch(request).then(async res => {
        if (!res.ok) {
            // tenta ler a mensagem que o back mandou; se não vier JSON, usa o status
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.message ?? `Erro ao listar projetos (${res.status})`)
        }
        return res.json()
    }).then(res => {res = res as Projeto[]; console.log(res); return res})
    // /* GS: Não faço ideia se é a maneira padrão de fazer conversão, mas é funcional e necessita de ponto e vírgula então gostei*/
    // .then(res => res.map((pro => {pro.dataFim = isoParaBR(pro.data_fim); pro.dataInicio = isoParaBR(pro.data_inicio); pro.financiadorCnpj = pro.financiador_cnpj; return pro})))
}

export function projetosQueryOptions(/* Aqui vão os filtros quando tiver*/) {
  return queryOptions({
    queryKey: ['gerencia', 'projetos'] as const,
    queryFn: lerProjetos,
  })
}