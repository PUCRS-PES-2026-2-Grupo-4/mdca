import { api } from '../../client/index.ts'
import { lerSessao, limparSessao } from '../../client/sessao.ts'
import type { TokenRequestDto } from './contrato.ts'

/**
 * POST /logout — invalida o refresh token no servidor e apaga a sessão do navegador.
 * A sessão local é apagada mesmo se o servidor não responder: quem clicou em sair saiu.
 */
export async function sair(): Promise<void> {
  const sessao = lerSessao()
  limparSessao()
  if (!sessao) return

  const corpo: TokenRequestDto = { refresh_token: sessao.refreshToken }
  await api.post('/auth/logout', corpo).catch(() => undefined)
}
