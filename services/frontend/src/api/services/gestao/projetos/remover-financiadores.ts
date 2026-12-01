import { api } from '../../../client/index.ts'

/**
 * DELETE /financiadores/{cnpj}?reason=… — `409` se há projetos vinculados.
 * O motivo é obrigatório e fica na auditoria.
 */
export function removerFinanciador(cnpj: string, motivo: string): Promise<void> {
  return api.delete(`/gestao/financiadores/${encodeURIComponent(cnpj)}`, { query: { reason: motivo } })
}
