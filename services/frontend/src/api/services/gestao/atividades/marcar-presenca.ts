import { api } from '../../../client/index.ts'
import type { ParticipanteAtividade } from './types.ts'

/** PATCH /participacoes-atividade/{cpf}/{id}?presenca= — marca presente ou ausente. */
export function marcarPresenca(atividadeId: number, pessoaCpf: string, presenca: boolean): Promise<ParticipanteAtividade> {
  return api.patch<ParticipanteAtividade>(
    `/gestao/participacoes-atividade/${encodeURIComponent(pessoaCpf)}/${atividadeId}`,
    undefined,
    { query: { presenca } },
  )
}
