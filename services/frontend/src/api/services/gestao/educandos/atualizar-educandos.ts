import type { AtualizarEducando, Educando,NovoEducando } from './types.ts'
import { brParaIso } from '../../../../lib/format.ts'

export function converteCorpo(dados: NovoEducando | AtualizarEducando) {
  return {
    dados,
    nascimento: dados.nascimento ? brParaIso(dados.nascimento) : undefined,
    identidadeEmissao: dados.identidadeEmissao ? brParaIso(dados.identidadeEmissao) : undefined,
  }
}

export async function atualizarEducando(cpfParaAtualizar: string, educandoAtualizado: AtualizarEducando): Promise<Educando> {
    const headers: Headers = new Headers()
    headers.set('Accept', 'application/json')
    headers.set('Content-Type', 'application/json')

    const body: string = JSON.stringify(converteCorpo(educandoAtualizado))

    const request: RequestInfo = new Request(
        `http://localhost:8081/educandos/${encodeURIComponent(cpfParaAtualizar)}`,
        {
            method: 'PATCH',
            headers: headers,
            body: body
        }
    )
    return fetch(request).then(async res => {
            if (!res.ok) {
                // tenta ler a mensagem que o back mandou; se não vier JSON, usa o status
                const detalhe = await res.json().catch(() => null)
                throw new Error(detalhe?.message ?? `Erro ao atualizar educando (${res.status})`)
            }
            return res.json()
        }).then(res => res.json()).then(res => {return res as Educando})
}