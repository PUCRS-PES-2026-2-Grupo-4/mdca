import { api } from '../../../client/index.ts'

/** DELETE /atividades/{id} — remove também as participações (e presenças) da atividade. */
export function removerAtividade(id: number): Promise<void> {
  return api.delete(`/gestao/atividades/${id}`)
}
