import { http, HttpResponse, type RequestHandler } from 'msw'
import {
  buscarUsuarioPorCredenciais,
  buscarUsuarioPorId,
  criarToken,
  MENSAGEM_USUARIO_INATIVO,
  revogarRefreshToken,
  tokenDoCabecalho,
  tokenValido,
} from '../usuarios.ts'
import { erro, rotaDeAuth } from './rota.ts'

async function corpoDe(request: Request): Promise<Record<string, unknown> | null> {
  const corpo: unknown = await request.json().catch(() => null)

  return typeof corpo === 'object' && corpo !== null ? (corpo as Record<string, unknown>) : null
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : ''
}

/** POST /login */
const login = http.post(rotaDeAuth('/login'), async ({ request }) => {
  const corpo = await corpoDe(request)
  if (!corpo) return erro(400, 'Corpo da requisição inválido.')

  const email = texto(corpo.email)
  const senha = texto(corpo.password)
  if (!email || !senha) return erro(400, 'Email e senha são obrigatórios.')

  const usuario = buscarUsuarioPorCredenciais(email, senha)
  if (!usuario) return erro(401, 'Credenciais inválidas.')
  // Como no auth-service: só depois de conferir a senha, para não revelar o status a quem não a sabe.
  if (usuario.status !== 'active') return erro(401, MENSAGEM_USUARIO_INATIVO)

  return HttpResponse.json({
    access_token: criarToken(usuario.id, 'access'),
    refresh_token: criarToken(usuario.id, 'refresh'),
  })
})

/** POST /refresh */
const refresh = http.post(rotaDeAuth('/refresh'), async ({ request }) => {
  const corpo = await corpoDe(request)
  if (!corpo) return erro(400, 'Corpo da requisição inválido.')

  const refreshToken = texto(corpo.refresh_token)
  if (!refreshToken) return erro(400, 'Refresh token é obrigatório.')

  const conteudo = tokenValido(refreshToken, 'refresh')
  const usuario = conteudo && buscarUsuarioPorId(Number(conteudo.sub))
  if (!usuario) return erro(401, 'Token de refresh inválido.')
  // Desativado ou banido depois do login: o refresh token é revogado e a sessão acaba aqui.
  if (usuario.status !== 'active') {
    revogarRefreshToken(refreshToken)
    return erro(401, MENSAGEM_USUARIO_INATIVO)
  }

  return HttpResponse.json({ access_token: criarToken(usuario.id, 'access') })
})

/** POST /logout */
const logout = http.post(rotaDeAuth('/logout'), async ({ request }) => {
  const corpo = await corpoDe(request)
  if (!corpo) return erro(400, 'Corpo da requisição inválido.')

  const refreshToken = texto(corpo.refresh_token)
  if (!refreshToken) return erro(400, 'Refresh token é obrigatório.')

  revogarRefreshToken(refreshToken)

  return HttpResponse.json({ message: 'Logout realizado com sucesso.' })
})

/** GET /me */
const me = http.get(rotaDeAuth('/me'), ({ request }) => {
  const token = tokenDoCabecalho(request)
  if (!token) return erro(401, 'Authorization header inválido.')

  const conteudo = tokenValido(token, 'access')
  const usuario = conteudo && buscarUsuarioPorId(Number(conteudo.sub))
  if (!usuario) return erro(401, 'Token inválido.')

  return HttpResponse.json(usuario)
})

/** Último das rotas de auth: o que o mock ainda não implementa (cadastro e gestão de usuários). */
const naoImplementada = http.all(rotaDeAuth('/*'), ({ request }) =>
  erro(501, `Rota não implementada no mock: ${request.method} ${new URL(request.url).pathname}`),
)

export const auth: RequestHandler[] = [login, refresh, logout, me, naoImplementada]
