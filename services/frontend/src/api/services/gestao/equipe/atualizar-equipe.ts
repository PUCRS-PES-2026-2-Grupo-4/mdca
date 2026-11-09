import { api } from '../../../client/index.ts'
import type { AtualizarFuncionario, Funcionario } from './types.ts'

/** PUT /funcionarios/{cpf} — substitui o funcionário inteiro, inclusive os projetos. */
export function atualizarFuncionario(cpf: string, funcionario: AtualizarFuncionario): Promise<Funcionario> {
  return api.put<Funcionario>(`/gestao/funcionarios/${encodeURIComponent(cpf)}`, funcionario)
}
