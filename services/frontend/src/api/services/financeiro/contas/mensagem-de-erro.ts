import { ApiError, mensagemDeErro } from '../../../client/index.ts'

/**
 * Quando outra pessoa excluiu a conta, `PATCH` e `DELETE` respondem `404`; a tela
 * recarrega a lista para a linha sumir.
 */
export function contaNaoExisteMais(erro: unknown): boolean {
  return erro instanceof ApiError && erro.status === 404
}

/**
 * O backend de contas responde em inglês: `409` "account already exists" no salvar,
 * `409` "account is in use" no excluir e `404` "account not found". A tela mostra o motivo
 * em português; o resto segue a mensagem do servidor.
 *
 * No excluir, o `409` vem tanto de lançamentos quanto de orçamentos antigos ligados à conta:
 * as duas chaves estrangeiras são `ON DELETE RESTRICT`.
 */
export function mensagemDeErroDaConta(erro: unknown, acao: 'salvar' | 'excluir'): string {
  if (contaNaoExisteMais(erro)) return 'Esta conta não existe mais.'
  if (erro instanceof ApiError && erro.status === 409) {
    return acao === 'excluir'
      ? 'Esta conta tem lançamentos ou orçamentos vinculados e não pode ser excluída.'
      : 'Este projeto já tem uma conta com o mesmo banco, agência e número.'
  }

  return mensagemDeErro(erro)
}
