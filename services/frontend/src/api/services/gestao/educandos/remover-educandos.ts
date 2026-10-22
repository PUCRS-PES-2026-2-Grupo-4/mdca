

export async function removerEducando(cpf: string): Promise<boolean> {
    const headers: Headers = new Headers()
    headers.set('Accept', 'application/json')

    const request: RequestInfo = new Request(
        `http://localhost:8081/educandos/${encodeURIComponent(cpf)}`,
        {
            method: 'DELETE',
            headers: headers,
        }
    )
    return fetch(request).then(res => {
        if (res.status !== 204) throw new Error(`Erro ao remover educando (${res.status})`)
            return true
    })
}