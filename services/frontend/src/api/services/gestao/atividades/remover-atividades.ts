export async function removerAtividade(atividadeId: number): Promise<boolean> {
    const headers: Headers = new Headers()
    headers.set('Accept', 'application/json')

    const request: RequestInfo = new Request(
        `http://localhost:8081/atividades/${atividadeId}`,
        {
            method: 'DELETE',
            headers: headers,
        }
    )
    return fetch(request).then(res => {
        if (res.status !== 204) throw new Error(`Erro ao remover atividade (${res.status})`)
        return true
    })
}