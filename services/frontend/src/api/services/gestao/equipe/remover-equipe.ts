import { api } from '../../../client/index.ts'

/**
 * DELETE /funcionarios/{cpf}?reason=… — remove o papel; a pessoa só sai junto se não for também educando.
 * O motivo é obrigatório e fica na auditoria.
 */
export function removerFuncionario(cpf: string, motivo: string): Promise<void> {
  return api.delete(`/gestao/funcionarios/${encodeURIComponent(cpf)}`, { query: { reason: motivo } })
}
