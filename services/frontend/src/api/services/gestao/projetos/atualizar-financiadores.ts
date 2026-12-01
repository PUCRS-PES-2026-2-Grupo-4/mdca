import { api } from '../../../client/index.ts'
import { financiadorParaCorpo } from './criar-financiadores.ts'
import type { Financiador, NovoFinanciador } from './types.ts'

/** PUT /financiadores/{cnpj} — substitui o financiador inteiro; o CNPJ não muda. */
export function atualizarFinanciador(cnpj: string, financiador: NovoFinanciador): Promise<Financiador> {
  return api.put<Financiador>(`/gestao/financiadores/${encodeURIComponent(cnpj)}`, financiadorParaCorpo(financiador))
}
