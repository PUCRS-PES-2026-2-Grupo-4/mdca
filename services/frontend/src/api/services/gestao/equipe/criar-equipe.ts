import type { Funcionario, NovoFuncionario } from './types.ts'

export async function criarFuncionario(funcionario : NovoFuncionario): Promise<Funcionario> {
    //converter os dados pra so passar os digitos de cpf e cnpj
    const corpo = {
        ...funcionario,
        cpf: funcionario.cpf.replace(/\D/g, ''),
        cnpj: funcionario.cnpj ? funcionario.cnpj.replace(/\D/g, '') : funcionario.cnpj,
    }

    const headers:Headers = new Headers()
    headers.set('Accept', 'application/json')
    headers.set('Content-Type', 'application/json')

    const body: string = JSON.stringify(corpo)

    const request: RequestInfo = new Request(
        'http://localhost:8081/equipe',
        {
            method: 'POST',
            headers: headers,
            body: body
        }
    )
    return fetch(request)
    .then(async res => {
        if (!res.ok) {
            const detalhe = await res.json().catch(() => null)
            throw new Error(detalhe?.error ?? `Erro ao criar funcionário (${res.status})`)
        }
        return res.json()
    })
    .then(res => {return res as Funcionario})
}