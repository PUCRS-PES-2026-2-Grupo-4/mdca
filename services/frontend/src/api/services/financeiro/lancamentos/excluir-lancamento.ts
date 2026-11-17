import { api } from '../../../client/index.ts'

/**
 * DELETE /transactions/{id}?reason=… — o motivo é obrigatório e fica na auditoria.
 * Vai na query porque corpo em DELETE nem sempre passa por proxies.
 */
export async function excluirLancamento(id: number, motivo: string): Promise<void> {
  await api.delete(`/financeiro/transactions/${id}`, { query: { reason: motivo } })
}
