import { api } from '../../../client/index.ts'
import type { AccountDto } from '../contrato.ts'
import { paraAccountInput, paraConta } from './adaptar-conta.ts'
import type { Conta, DadosDaConta, NovaConta } from './types.ts'

const contasDo = (projetoId: number) => `/financeiro/projects/${projetoId}/accounts`

/** POST /projects/{projectId}/accounts */
export async function criarConta({ projetoId, ...dados }: NovaConta): Promise<Conta> {
  return paraConta(await api.post<AccountDto>(contasDo(projetoId), paraAccountInput(dados)))
}

/** PATCH /projects/{projectId}/accounts/{id}: manda os quatro campos, o projeto não muda. */
export async function atualizarConta(conta: Pick<Conta, 'id' | 'projetoId'>, dados: DadosDaConta): Promise<Conta> {
  return paraConta(
    await api.patch<AccountDto>(`${contasDo(conta.projetoId)}/${conta.id}`, paraAccountInput(dados)),
  )
}

/** DELETE /projects/{projectId}/accounts/{id}: `409` quando algum lançamento ou orçamento ainda usa a conta. */
export async function removerConta(conta: Pick<Conta, 'id' | 'projetoId'>): Promise<void> {
  await api.delete(`${contasDo(conta.projetoId)}/${conta.id}`)
}
