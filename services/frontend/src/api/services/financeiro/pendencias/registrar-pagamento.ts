import { api } from '../../../client/index.ts'
import type { PaymentResponseDto } from '../contrato.ts'
import { paraLancamento } from '../lancamentos/adaptar-lancamento.ts'
import type { Lancamento } from '../lancamentos/types.ts'

export type PagamentoRegistrado = {
  /** O lançamento pago que o backend criou a partir da pendência. */
  lancamento: Lancamento
  /** Como a pendência ficou: `null` se foi consumida; a recorrente passa para a próxima ocorrência. */
  pendencia: Lancamento | null
}

/**
 * POST /transactions/{id}/payment — registra a pendência como paga (ou recebida).
 * Sem `data`, o backend usa a data de hoje.
 */
export async function registrarPagamento(id: number, data?: string): Promise<PagamentoRegistrado> {
  const resposta = await api.post<PaymentResponseDto>(
    `/financeiro/transactions/${id}/payment`,
    data ? { date: data } : {},
  )

  return {
    lancamento: paraLancamento(resposta.transaction),
    pendencia: resposta.pending ? paraLancamento(resposta.pending) : null,
  }
}
