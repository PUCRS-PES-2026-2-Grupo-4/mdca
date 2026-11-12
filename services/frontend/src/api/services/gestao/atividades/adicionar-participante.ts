import { api } from '../../../client/index.ts'
import type { ParticipanteAtividade } from './types.ts'

/**
 * POST /participacoes-atividade/ — inscreve como ausente. Só aceita educando, e do projeto da
 * atividade quando ela tem um (senão `422`).
 */
export function adicionarParticipante(atividadeId: number, pessoaCpf: string): Promise<ParticipanteAtividade> {
  return api.post<ParticipanteAtividade>('/gestao/participacoes-atividade/', { pessoaCpf, atividadeId })
}
