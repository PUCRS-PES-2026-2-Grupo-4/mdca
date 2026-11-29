import { http, HttpResponse, type RequestHandler } from 'msw'
import type { UserDto, UserRoleDto, UserStatusDto } from '../../api/services/auth/contrato.ts'
import {
  atualizarUsuario,
  buscarUsuarioPorCredenciais,
  buscarUsuarioPorId,
  cadastrarUsuario,
  criarToken,
  ehAdmin,
  listarUsuarios,
  revogarRefreshToken,
  tokenDoCabecalho,
  tokenValido,
  usuarioJaExiste,
} from '../usuarios.ts'
import { erro, rotaDeAuth } from './rota.ts'

async function corpoDe(request: Request): Promise<Record<string, unknown> | null> {
  const corpo: unknown = await request.json().catch(() => null)

  return typeof corpo === 'object' && corpo !== null ? (corpo as Record<string, unknown>) : null
}

/** Como no auth-service: inativo e banido não entram nem usam a sessão. */
const USUARIO_BLOQUEADO = 'Usuário inativo ou bloqueado.'

function bloqueado(usuario: UserDto): boolean {
  return usuario.status === 'inactive' || usuario.status === 'banned'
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
  if (bloqueado(usuario)) return erro(403, USUARIO_BLOQUEADO)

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
  if (bloqueado(usuario)) return erro(401, USUARIO_BLOQUEADO)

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
  if (bloqueado(usuario)) return erro(401, USUARIO_BLOQUEADO)

  return HttpResponse.json(usuario)
})

const PAPEIS: readonly UserRoleDto[] = ['finance', 'management', 'admin']
const STATUS: readonly UserStatusDto[] = ['active', 'inactive', 'banned']

/** Dono do access token da requisição, como o `CurrentUser` do auth-service. */
function usuarioDaRequisicao(request: Request): UserDto | null {
  const token = tokenDoCabecalho(request)
  const conteudo = token && tokenValido(token, 'access')

  return conteudo ? buscarUsuarioPorId(Number(conteudo.sub)) : null
}

/** Rotas de administração: 401 sem sessão, 403 sem papel de admin. */
function exigirAdmin(request: Request, acao: string): UserDto | Response {
  const usuario = usuarioDaRequisicao(request)
  if (!usuario) return erro(401, 'Token inválido.')
  if (bloqueado(usuario)) return erro(401, USUARIO_BLOQUEADO)
  if (!ehAdmin(usuario)) return erro(403, `Acesso negado. Apenas administradores podem ${acao}.`)

  return usuario
}

function inteiro(valor: string | null, padrao: number): number {
  const numero = Number(valor)

  return valor !== null && Number.isInteger(numero) ? numero : padrao
}

/** POST /register — só administrador, como no auth-service. Não devolve tokens. */
const register = http.post(rotaDeAuth('/register'), async ({ request }) => {
  const admin = exigirAdmin(request, 'cadastrar usuários')
  if (admin instanceof Response) return admin

  const corpo = await corpoDe(request)
  if (!corpo) return erro(400, 'Corpo da requisição inválido.')

  const username = texto(corpo.username).trim()
  const email = texto(corpo.email).trim()
  const senha = texto(corpo.password)
  const papel = (texto(corpo.role).trim().toLowerCase() || 'finance') as UserRoleDto
  if (!username || !email || !senha) return erro(400, 'Username, email e senha são obrigatórios.')
  if (senha.length < 6) return erro(400, 'Senha deve ter pelo menos 6 caracteres.')
  if (!PAPEIS.includes(papel)) return erro(400, `Role inválido. Valores permitidos: ${PAPEIS.join(', ')}`)
  if (usuarioJaExiste(username, email)) return erro(409, 'Username ou email já cadastrado.')

  const usuario = cadastrarUsuario({ username, email, roles: [papel], senha })

  return HttpResponse.json({ message: 'Usuário registrado com sucesso.', user: usuario }, { status: 201 })
})

/** GET /users */
const users = http.get(rotaDeAuth('/users'), ({ request }) => {
  const admin = exigirAdmin(request, 'listar usuários')
  if (admin instanceof Response) return admin

  const parametros = new URL(request.url).searchParams
  const limit = inteiro(parametros.get('limit'), 10)
  const offset = inteiro(parametros.get('offset'), 0)

  return HttpResponse.json({ ...listarUsuarios(limit, offset), limit, offset })
})

/** PATCH /users/:id/status */
const status = http.patch(rotaDeAuth('/users/:id/status'), async ({ request, params }) => {
  const admin = exigirAdmin(request, 'atualizar status')
  if (admin instanceof Response) return admin

  const corpo = await corpoDe(request)
  if (!corpo) return erro(400, 'Corpo da requisição inválido.')
  const novo = texto(corpo.status).trim().toLowerCase() as UserStatusDto
  if (!novo) return erro(400, "Campo 'status' é obrigatório.")
  if (!STATUS.includes(novo)) return erro(400, `Status inválido. Valores permitidos: ${STATUS.join(', ')}`)

  const usuario = atualizarUsuario(Number(params.id), { status: novo })
  if (!usuario) return erro(404, 'Usuário não encontrado.')

  return HttpResponse.json({ message: 'Status do usuário atualizado com sucesso.', user: usuario })
})

/** PATCH /users/:id/password */
const password = http.patch(rotaDeAuth('/users/:id/password'), async ({ request, params }) => {
  const admin = exigirAdmin(request, 'alterar senhas')
  if (admin instanceof Response) return admin

  const corpo = await corpoDe(request)
  if (!corpo) return erro(400, 'Corpo da requisição inválido.')
  const senha = texto(corpo.password)
  if (!senha) return erro(400, "Campo 'password' é obrigatório.")
  if (senha.length < 6) return erro(400, 'Senha deve ter pelo menos 6 caracteres.')

  const usuario = atualizarUsuario(Number(params.id), { senha })
  if (!usuario) return erro(404, 'Usuário não encontrado.')

  return HttpResponse.json({ message: 'Senha do usuário atualizada com sucesso.', user: usuario })
})

/** Último das rotas de auth: o que o mock ainda não implementa. */
const naoImplementada = http.all(rotaDeAuth('/*'), ({ request }) =>
  erro(501, `Rota não implementada no mock: ${request.method} ${new URL(request.url).pathname}`),
)

export const auth: RequestHandler[] = [login, refresh, logout, me, register, users, status, password, naoImplementada]
