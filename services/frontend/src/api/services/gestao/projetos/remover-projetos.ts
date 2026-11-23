import { api } from '../../../client/index.ts'

/** DELETE /projetos/{id} — as atividades do projeto ficam, sem projeto. */
export function removerProjeto(id: number): Promise<void> {
  return api.delete(`/gestao/projetos/${id}`)
}
