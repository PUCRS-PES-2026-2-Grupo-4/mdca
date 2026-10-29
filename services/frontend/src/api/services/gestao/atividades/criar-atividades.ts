import type { AtividadeDetalhe, NovaAtividade } from './types.ts'

export async function criarAtividade(atividade: NovaAtividade): Promise<AtividadeDetalhe> {
    const headers: Headers = new Headers()
    headers.set('Accept', 'application/json')
    headers.set('Content-Type', 'application/json')

    const body: string = JSON.stringify(atividade)

    const request: RequestInfo = new Request(
        'http://localhost:8081/atividades',
        {
            method: 'POST',
            headers: headers,
            body: body
        }
    )
    return fetch(request).then(async res => {
        if (!res.ok) {
            // tenta ler a mensagem que o back mandou; se não vier JSON, usa o status
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.error ?? detalhe?.message ?? `Erro ao criar atividade (${res.status})`)
        }
        return res.json()
    }).then(res => { return res as AtividadeDetalhe })
}