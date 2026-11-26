import { api } from '../../../client/index.ts'

/**
 * DELETE /participacoes-atividade/{cpf}/{id}?reason=… — tira a pessoa da atividade, com a presença junto.
 * O motivo é obrigatório e fica na auditoria.
 */
export function removerParticipante(atividadeId: number, pessoaCpf: string, motivo: string): Promise<void> {
  return api.delete(`/gestao/participacoes-atividade/${encodeURIComponent(pessoaCpf)}/${atividadeId}`, {
    query: { reason: motivo },
  })
}
