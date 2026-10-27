import type { AtualizarFuncionario, Funcionario } from './types.ts'

export async function atualizarFuncionario(cpfParaAtualizar : string, funcionarioAtualizado : AtualizarFuncionario): Promise<Funcionario> {
    //converter os dados pra so passar os digitos de cpf e cnpj
    const cpf = cpfParaAtualizar.replace(/\D/g, '')
    const corpo = {
        ...funcionarioAtualizado,
        cnpj: funcionarioAtualizado.cnpj ? funcionarioAtualizado.cnpj.replace(/\D/g, '') : funcionarioAtualizado.cnpj,
    }

    const headers:Headers = new Headers()
    headers.set('Accept', 'application/json')
    headers.set('Content-Type', 'application/json')

    const body: string = JSON.stringify(corpo)

    const request: RequestInfo = new Request(
        `http://localhost:8081/equipe/${cpf}`,
        {
            method: 'PUT',
            headers: headers,
            body: body
        }
    )
    return fetch(request)
    .then(async res => {
        if (!res.ok) {
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.error ?? `Erro ao atualizar funcionário (${res.status})`)
        }
        return res.json()
    })
    .then(res => {return res as Funcionario})
}