import { api } from '../../../client/index.ts'

/** DELETE /funcionarios/{cpf} — remove o papel; a pessoa só sai junto se não for também educando. */
export function removerFuncionario(cpf: string): Promise<void> {
  return api.delete(`/gestao/funcionarios/${encodeURIComponent(cpf)}`)
}
