
export async function removerProjeto(projetoId : number): Promise<boolean> {

    const headers:Headers = new Headers()
    headers.set('Accept', 'application/json')

    const request: RequestInfo = new Request(
        // GS: não sei quem achou que CRASE devia ser usada em uma linguagem de programação, mas é o que permite string com templates aqui
        `http://localhost:8081/projetos/${projetoId}`,
        {
            method: 'DELETE',
            headers: headers,
        }
    )
    return fetch(request).then(res => {
        if (res.status !== 204) throw new Error(`Erro ao remover projeto (${res.status})`)
            return true
    })
}