import { api } from '../../../client/index.ts'

/**
 * DELETE /atividades/{id}?reason=… — remove também as participações (e presenças) da atividade.
 * O motivo é obrigatório e fica na auditoria.
 */
export function removerAtividade(id: number, motivo: string): Promise<void> {
  return api.delete(`/gestao/atividades/${id}`, { query: { reason: motivo } })
}
