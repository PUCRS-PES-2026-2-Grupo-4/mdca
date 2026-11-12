import { api } from '../../../client/index.ts'

/** DELETE /participacoes-atividade/{cpf}/{id} — tira a pessoa da atividade, com a presença junto. */
export function removerParticipante(atividadeId: number, pessoaCpf: string): Promise<void> {
  return api.delete(`/gestao/participacoes-atividade/${encodeURIComponent(pessoaCpf)}/${atividadeId}`)
}
