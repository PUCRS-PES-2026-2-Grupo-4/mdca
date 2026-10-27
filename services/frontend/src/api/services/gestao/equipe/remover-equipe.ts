export async function removerFuncionario(cpf : string): Promise<boolean> {
    const headers:Headers = new Headers()
    headers.set('Accept', 'application/json')

    const request: RequestInfo = new Request(
        `http://localhost:8081/equipe/${cpf.replace(/\D/g, '')}`,
        {
            method: 'DELETE',
            headers: headers,
        }
    )
    return fetch(request).then(async res => {
        if (res.status !== 204) {
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.error ?? `Erro ao remover funcionário (${res.status})`)
        }
        return true
    })
}