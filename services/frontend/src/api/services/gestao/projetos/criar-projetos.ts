import type { Projeto, NovoProjeto } from './types.ts'
import { brParaIso } from '../../../../lib/format.ts'

//GF: pelo que entendi, isso ta sendo usado pelo financeiro na busca dos lancamentos listados, nao sei se usariamos aqui
// function normalizar(texto: string): string {
//   return texto
//     .toLowerCase()
//     .normalize('NFD')
//     .replace(/[\u0300-\u036f]/g, '')
// }

// function converteCNPJ(cnpj: string|undefined): string{
//     if( cnpj == undefined) {
//         return ''
//     }
//     return cnpj.replaceAll('.','').replaceAll('-','').replaceAll('/','')
// }

export async function criarProjeto(projeto : NovoProjeto): Promise<Projeto> {
    // GS: Mantendo todas conversões nessas funções por enquanto
    // projeto.data_inicio = brParaIso(projeto.dataInicio)
    // if (projeto.dataFim !== undefined) {
    //     projeto.data_fim = brParaIso(projeto.dataFim)
    // }
    //Por enquanto sem converter o cnpj pois esta dando conflito de formatacao
    // if (projeto.financiadorCnpj !== undefined) {
    //     // GS: provavelmente fazer uma função de conversão de CNPJ, mas por enquanto vai na mão
    //     projeto.financiador_cnpj = converteCNPJ(projeto.financiadorCnpj)
    // }
    //projeto.financiadorCnpj = converteCNPJ(projeto.financiadorCnpj)
    projeto.dataInicio = brParaIso(projeto.dataInicio)
    if (projeto.dataFim !=undefined) {
        projeto.dataFim = brParaIso(projeto.dataFim)    
    }
    
    const headers:Headers = new Headers()
    headers.set('Accept', 'application/json')
    headers.set('Content-Type', 'application/json')

    const body: string = JSON.stringify(projeto, ['nome','tipo','dataInicio','dataFim','financiadorCnpj'])

    const request: RequestInfo = new Request(
        'http://localhost:8081/projetos/',
        {
            method: 'POST',
            headers: headers,
            body: body
        }
    )
    console.log(body)
    return fetch(request).then(async res => {
            if (!res.ok) {
                // tenta ler a mensagem que o back mandou; se não vier JSON, usa o status
                const detalhe = await res.json().catch(() => null)
                throw new Error(detalhe?.message ?? `Erro ao criar projeto (${res.status})`)
            }
            return res.json()
        })
        .then(res => {return res as Projeto})
}
