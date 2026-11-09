import { api } from '../../../client/index.ts'
import type { Funcionario, NovoFuncionario } from './types.ts'

/** POST /funcionarios/ — se o CPF já existe como educando, a pessoa é reaproveitada. */
export function criarFuncionario(funcionario: NovoFuncionario): Promise<Funcionario> {
  return api.post<Funcionario>('/gestao/funcionarios/', funcionario)
}
