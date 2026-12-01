import { ApiError, mensagemDeErro } from '../../../client/index.ts'

/**
 * O backend de contas responde `409` em inglês ("account already exists" no salvar,
 * "account is in use" no excluir). A tela mostra o motivo em português; o resto segue
 * a mensagem do servidor.
 */
export function mensagemDeErroDaConta(erro: unknown, acao: 'salvar' | 'excluir'): string {
  if (erro instanceof ApiError && erro.status === 409) {
    return acao === 'excluir'
      ? 'Esta conta tem lançamentos e não pode ser excluída.'
      : 'Este projeto já tem uma conta com o mesmo banco, agência e número.'
  }

  return mensagemDeErro(erro)
}
