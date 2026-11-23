import { api } from '../../../client/index.ts'
import type { Atividade, NovaAtividade } from './types.ts'

/** Corpo do POST e do PUT: sem projeto vai `null` (o PUT substitui tudo). */
export function paraCorpo(atividade: NovaAtividade) {
  return { titulo: atividade.titulo, dataHora: atividade.dataHora, projetoId: atividade.projetoId ?? null }
}

/** POST /atividades/ */
export function criarAtividade(atividade: NovaAtividade): Promise<Atividade> {
  return api.post<Atividade>('/gestao/atividades/', paraCorpo(atividade))
}
