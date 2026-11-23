import { api } from '../../../client/index.ts'
import { paraCorpo } from './criar-atividades.ts'
import type { Atividade, NovaAtividade } from './types.ts'

/** PUT /atividades/{id} — substitui a atividade inteira; sem `projetoId` ela fica avulsa. */
export function atualizarAtividade(id: number, atividade: NovaAtividade): Promise<Atividade> {
  return api.put<Atividade>(`/gestao/atividades/${id}`, paraCorpo(atividade))
}
