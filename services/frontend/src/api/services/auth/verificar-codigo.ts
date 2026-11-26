import { api } from '../../client/index.ts'
import type { PasswordResetTokenDto, PasswordResetVerifyDto } from './contrato.ts'

/**
 * POST /password-reset/verify — troca o código do e-mail por um token de redefinição.
 * Código errado ou vencido chega como `ApiError` 400; depois de 5 erros o código deixa de valer.
 */
export async function verificarCodigo({ email, codigo }: { email: string; codigo: string }): Promise<string> {
  const corpo: PasswordResetVerifyDto = { email: email.trim(), code: codigo }
  const resposta = await api.post<PasswordResetTokenDto>('/auth/password-reset/verify', corpo)

  return resposta.reset_token
}
