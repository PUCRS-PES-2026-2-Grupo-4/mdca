import type { Projeto, NovoProjeto } from './types.ts'
//import { brParaIso } from '../../../../lib/format.ts'

export async function atualizarProjeto(idParaAtualizar : number, projetoAtualizado : NovoProjeto): Promise<Projeto> {
    // // GS: Mantendo todas conversões nessas funções por enquanto
    // projetoAtualizado.data_inicio = brParaIso(projetoAtualizado.dataInicio)
    // if (projetoAtualizado.dataFim !== undefined) {
    //     projetoAtualizado.data_fim = brParaIso(projetoAtualizado.dataFim)
    // }
    // if (projetoAtualizado.financiadorCnpj !== undefined) {
    //     // GS: provavelmente fazer uma função de conversão de CNPJ, mas por enquanto vai na mão
    //     projetoAtualizado.financiador_cnpj = projetoAtualizado.financiadorCnpj.replaceAll('.','').replaceAll('-','').replaceAll('/','')
    // }

    const headers:Headers = new Headers()
    headers.set('Accept', 'application/json')
    headers.set('Content-Type', 'application/json')

    const body: string = JSON.stringify(projetoAtualizado, ['nome','dataInicio','dataFim','tipo','financiadorCnpj'])

    const request: RequestInfo = new Request(
        `http://localhost:8081/projetos/${idParaAtualizar}`,
        {
            method: 'PATCH',
            headers: headers,
            body: body
        }
    )
    console.log(body)
    return fetch(request).then(async res => {
            if (!res.ok) {
                // tenta ler a mensagem que o back mandou; se não vier JSON, usa o status
                const detalhe = await res.json().catch(() => null)
                throw new Error(detalhe?.message ?? `Erro ao atualizar projeto (${res.status})`)
            }
            return res.json()
        }).then(res => res.json()).then(res => {return res as Projeto})
}