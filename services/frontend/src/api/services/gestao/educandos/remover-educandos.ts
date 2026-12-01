import { api } from '../../../client/index.ts'

/**
 * DELETE /educandos/{cpf}?reason=… — remove o papel; a pessoa só sai junto se não for também funcionário.
 * O motivo é obrigatório e fica na auditoria.
 */
export function removerEducando(cpf: string, motivo: string): Promise<void> {
  return api.delete(`/gestao/educandos/${encodeURIComponent(cpf)}`, { query: { reason: motivo } })
}
