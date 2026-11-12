import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import type { ParticipanteAtividade } from './types.ts'

/** GET /participacoes-atividade/atividade/{id} — participantes em ordem de nome, com a presença. */
export function lerParticipantes(atividadeId: number): Promise<ParticipanteAtividade[]> {
  return api.get<ParticipanteAtividade[]>(`/gestao/participacoes-atividade/atividade/${atividadeId}`)
}

export function participantesQueryOptions(atividadeId: number) {
  return queryOptions({
    queryKey: ['gestao', 'atividades', atividadeId, 'participantes'] as const,
    queryFn: () => lerParticipantes(atividadeId),
  })
}
