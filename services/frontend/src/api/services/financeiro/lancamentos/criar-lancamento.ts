import { api } from '../../../client/index.ts'
import type { TransactionDetailDto } from '../contrato.ts'
import { paraLancamento, paraTransactionInput } from './adaptar-lancamento.ts'
import type { Lancamento, NovoLancamento } from './types.ts'

/** POST /transactions */
export async function criarLancamento(dados: NovoLancamento): Promise<Lancamento> {
  const criado = await api.post<TransactionDetailDto>('/financeiro/transactions', paraTransactionInput(dados))

  return paraLancamento(criado)
}
