import { api } from '../../client/index.ts'
import type { MessageDto, PasswordResetConfirmDto } from './contrato.ts'
import type { NovaSenha } from './types.ts'

/**
 * POST /password-reset/confirm — grava a senha nova com o token da verificação.
 * Senha curta ou token vencido/já usado chegam como `ApiError` 400. Devolve a mensagem do servidor.
 */
export async function redefinirSenha({ token, senha }: NovaSenha): Promise<string> {
  const corpo: PasswordResetConfirmDto = { reset_token: token, password: senha }
  const resposta = await api.post<MessageDto>('/auth/password-reset/confirm', corpo)

  return resposta.message
}
