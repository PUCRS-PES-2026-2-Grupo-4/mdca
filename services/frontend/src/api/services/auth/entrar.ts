import { api } from '../../client/index.ts'
import { gravarSessao } from '../../client/sessao.ts'
import type { LoginRequestDto, TokenPairDto } from './contrato.ts'
import type { Credenciais } from './types.ts'

/**
 * POST /login — confere e-mail e senha e abre a sessão.
 * Senha errada ou e-mail desconhecido chegam como `ApiError` 401.
 */
export async function entrar({ email, senha }: Credenciais): Promise<void> {
  const corpo: LoginRequestDto = { email: email.trim(), password: senha }
  const tokens = await api.post<TokenPairDto>('/auth/login', corpo)

  gravarSessao({ accessToken: tokens.access_token, refreshToken: tokens.refresh_token })
}
