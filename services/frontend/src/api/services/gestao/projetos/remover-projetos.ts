import { api } from '../../../client/index.ts'

/**
 * DELETE /projetos/{id}?reason=… — as atividades do projeto ficam, sem projeto.
 * O motivo é obrigatório e fica na auditoria.
 */
export function removerProjeto(id: number, motivo: string): Promise<void> {
  return api.delete(`/gestao/projetos/${id}`, { query: { reason: motivo } })
}
