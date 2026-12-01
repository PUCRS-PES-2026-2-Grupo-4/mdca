import { api, ApiError, urlDaApi } from '../../client/index.ts'
import type { PasswordResetRequestDto, PasswordResetRequestedDto } from './contrato.ts'
import type { CodigoSolicitado, PedidoDeCodigo } from './types.ts'

/** GET /password-reset/challenge — de onde o widget de captcha busca o desafio (ALTCHA). */
export const URL_DO_DESAFIO = urlDaApi('/auth/password-reset/challenge')

/**
 * POST /password-reset/request — pede o código de recuperação por e-mail.
 * A resposta é a mesma exista ou não o e-mail. Captcha ou e-mail inválido chegam como
 * `ApiError` 400; pedido antes da hora, como 429 (veja `esperaDoErro`).
 */
export async function solicitarRedefinicao({ email, captcha }: PedidoDeCodigo): Promise<CodigoSolicitado> {
  const corpo: PasswordResetRequestDto = { email: email.trim(), altcha: captcha }
  const resposta = await api.post<PasswordResetRequestedDto>('/auth/password-reset/request', corpo)

  return { mensagem: resposta.message, aguardarSegundos: resposta.retry_after_seconds }
}

/** Segundos que o servidor mandou esperar num 429 (`retry_after_seconds`); `null` para outros erros. */
export function esperaDoErro(erro: unknown): number | null {
  if (!(erro instanceof ApiError) || erro.status !== 429) return null

  const corpo = erro.corpo
  const segundos =
    typeof corpo === 'object' && corpo !== null && 'retry_after_seconds' in corpo
      ? Number(corpo.retry_after_seconds)
      : NaN

  return Number.isFinite(segundos) && segundos > 0 ? Math.ceil(segundos) : null
}
