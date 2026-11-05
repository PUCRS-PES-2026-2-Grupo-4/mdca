import type { AtividadeDetalhe, NovaAtividade } from './types.ts'

// Se um participante for enviado, quem não estiver na lista é removido da atividade (e perde a presença registrada).
export async function atualizarAtividade(idParaAtualizar: number, atividadeAtualizada: NovaAtividade): Promise<AtividadeDetalhe> {
    const headers: Headers = new Headers()
    headers.set('Accept', 'application/json')
    headers.set('Content-Type', 'application/json')

    const body: string = JSON.stringify(atividadeAtualizada)

    const request: RequestInfo = new Request(
        `http://localhost:8081/atividades/${idParaAtualizar}`,
        {
            method: 'PATCH',
            headers: headers,
            body: body
        }
    )
    return fetch(request).then(async res => {
        if (!res.ok) {
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.error ?? detalhe?.message ?? `Erro ao atualizar atividade (${res.status})`)
        }
        return res.json()
    }).then(res => { return res as AtividadeDetalhe })
}