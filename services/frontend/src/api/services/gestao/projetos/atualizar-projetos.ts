import { api } from '../../../client/index.ts'
import { paraCorpo } from './criar-projetos.ts'
import type { NovoProjeto, Projeto } from './types.ts'

/** PUT /projetos/{id} — substitui o projeto inteiro: o que vier vazio fica sem valor. */
export function atualizarProjeto(id: number, projeto: NovoProjeto): Promise<Projeto> {
  return api.put<Projeto>(`/gestao/projetos/${id}`, paraCorpo(projeto))
}
