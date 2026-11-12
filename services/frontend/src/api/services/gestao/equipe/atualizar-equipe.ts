import { api } from '../../../client/index.ts'
import type { AtualizarFuncionario, Funcionario } from './types.ts'

/**
 * O funcionário lido, como corpo do PUT. O PUT substitui tudo, então o formulário parte disto e
 * troca só o que edita: assim os campos que a tela não mostra não viram `null`.
 */
export function paraEntrada(funcionario: Funcionario): AtualizarFuncionario {
  const { projetos, ...campos } = funcionario
  const entrada: AtualizarFuncionario & { cpf?: string } = {
    ...campos,
    projetoIds: projetos.map((projeto) => projeto.id),
  }
  // O CPF vai no caminho do PUT.
  delete entrada.cpf

  return entrada
}

/** PUT /funcionarios/{cpf} — substitui o funcionário inteiro, inclusive os projetos. */
export function atualizarFuncionario(cpf: string, funcionario: AtualizarFuncionario): Promise<Funcionario> {
  return api.put<Funcionario>(`/gestao/funcionarios/${encodeURIComponent(cpf)}`, funcionario)
}
