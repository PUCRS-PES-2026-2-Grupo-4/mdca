import { api } from '../../../client/index.ts'

/** DELETE /educandos/{cpf} — remove o papel; a pessoa só sai junto se não for também funcionário. */
export function removerEducando(cpf: string): Promise<void> {
  return api.delete(`/gestao/educandos/${encodeURIComponent(cpf)}`)
}
