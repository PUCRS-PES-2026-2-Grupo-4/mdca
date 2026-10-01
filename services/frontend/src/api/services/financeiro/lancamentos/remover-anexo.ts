import { api } from '../../../client/index.ts'

/** DELETE /transactions/{id}/attachments/{attachmentId} */
export async function removerAnexo(lancamentoId: number, anexoId: number): Promise<void> {
  await api.delete(`/financeiro/transactions/${lancamentoId}/attachments/${anexoId}`)
}
