import { http } from 'msw'
import { tokenDoCabecalho, tokenValido } from '../usuarios.ts'
import { erro, rota } from './rota.ts'

/**
 * Faz o mock do financeiro se comportar como um backend protegido: sem access token,
 * ou com ele vencido, responde 401. Só olha a validade do token, não a assinatura,
 * então vale tanto para o token do mock quanto para o do auth-service de verdade.
 */
export const exigirToken = http.all(rota('/*'), ({ request }) => {
  const token = tokenDoCabecalho(request)
  if (!token) return erro(401, 'Authorization header inválido.')
  if (!tokenValido(token, 'access')) return erro(401, 'Token expirado.')

  return undefined
})
