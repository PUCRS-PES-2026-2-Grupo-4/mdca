import { api } from '../../../client/index.ts'
import type { TransactionDetailDto } from '../contrato.ts'
import { paraLancamento, paraTransactionInput } from './adaptar-lancamento.ts'
import type { Lancamento, NovoLancamento } from './types.ts'

/** PUT /transactions/{id} */
export async function atualizarLancamento(id: number, dados: NovoLancamento): Promise<Lancamento> {
  const atualizado = await api.put<TransactionDetailDto>(
    `/financeiro/transactions/${id}`,
    paraTransactionInput(dados),
  )

  return paraLancamento(atualizado)
}
