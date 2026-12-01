/**
 * Usuários e tokens do mock de autenticação (`handlers/auth.ts`).
 * Os tokens têm o formato de um JWT (`cabeçalho.conteúdo.assinatura`), mas sem assinatura
 * de verdade: servem para o frontend exercitar login, expiração e renovação sem backend.
 */
import type { UserDto } from '../api/services/auth/contrato.ts'

type UsuarioDoMock = UserDto & { senha: string }

/** Senha de todos os usuários da semente. Só existe no mock. */
export const SENHA_DO_MOCK = 'mdca1234'

const CRIADO_EM = '2026-08-01T12:00:00Z'

/** Mensagem do auth-service para login ou refresh de quem não está `active`. */
export const MENSAGEM_USUARIO_INATIVO = 'Usuário inativo ou bloqueado.'

function semente(): UsuarioDoMock[] {
  return (
    [
      { id: 1, username: 'admin', email: 'admin@mdca.org', roles: ['admin'] },
      { id: 2, username: 'financeiro', email: 'financeiro@mdca.org', roles: ['finance'] },
      { id: 3, username: 'projetos', email: 'projetos@mdca.org', roles: ['management'] },
      // Não conseguem entrar nem renovar a sessão: o auth-service responde 401.
      { id: 4, username: 'inativo', email: 'inativo@mdca.org', roles: ['finance'], status: 'inactive' },
      { id: 5, username: 'banido', email: 'banido@mdca.org', roles: ['management'], status: 'banned' },
    ] satisfies (Pick<UserDto, 'id' | 'username' | 'email' | 'roles'> & { status?: UserDto['status'] })[]
  ).map((usuario) => ({
    status: 'active',
    ...usuario,
    created_at: CRIADO_EM,
    updated_at: CRIADO_EM,
    senha: SENHA_DO_MOCK,
  }))
}

/** Muda com cadastro, troca de senha e de status; `reiniciarSessoes` volta à semente. */
let USUARIOS: UsuarioDoMock[] = semente()

export type TipoDeToken = 'access' | 'refresh'

export type ConteudoDoToken = {
  sub: string
  type: TipoDeToken
  /** Vencimento, em segundos desde 1970 (como no JWT). */
  exp: number
  /** Número de série dos tokens do mock (crescente); tokens de fora não têm. */
  jti?: number
}

const VALIDADE_EM_SEGUNDOS: Record<TipoDeToken, number> = {
  access: 15 * 60,
  refresh: 24 * 60 * 60,
}

/** Refresh tokens que passaram pelo logout. */
const revogados = new Set<string>()

/** Por usuário: refresh tokens com `jti` até este valor não valem (a senha foi redefinida). */
const sessoesEncerradasAte = new Map<number, number>()

let sequencia = 0

function paraBase64Url(texto: string): string {
  return btoa(texto).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function deBase64Url(texto: string): string {
  return atob(texto.replace(/-/g, '+').replace(/_/g, '/'))
}

function agoraEmSegundos(): number {
  return Math.floor(Date.now() / 1000)
}

export function criarToken(usuarioId: number, tipo: TipoDeToken, validade = VALIDADE_EM_SEGUNDOS[tipo]): string {
  const cabecalho = paraBase64Url(JSON.stringify({ alg: 'none', typ: 'JWT' }))
  // `jti` só garante que dois tokens criados no mesmo segundo sejam diferentes.
  const conteudo = paraBase64Url(
    JSON.stringify({ sub: String(usuarioId), type: tipo, exp: agoraEmSegundos() + validade, jti: ++sequencia }),
  )

  return `${cabecalho}.${conteudo}.mock`
}

/** Lê o conteúdo de um JWT sem conferir a assinatura. Serve também para tokens do auth-service de verdade. */
export function lerToken(token: string): ConteudoDoToken | null {
  try {
    const conteudo: unknown = JSON.parse(deBase64Url(token.split('.')[1] ?? ''))
    if (typeof conteudo !== 'object' || conteudo === null) return null

    const { sub, type, exp, jti } = conteudo as Record<string, unknown>
    if (typeof sub !== 'string' || typeof exp !== 'number') return null
    if (type !== 'access' && type !== 'refresh') return null

    return { sub, type, exp, ...(typeof jti === 'number' && { jti }) }
  } catch {
    return null
  }
}

/** Token do tipo esperado e ainda dentro da validade. */
export function tokenValido(token: string, tipo: TipoDeToken): ConteudoDoToken | null {
  const conteudo = lerToken(token)
  if (!conteudo || conteudo.type !== tipo) return null
  if (conteudo.exp <= agoraEmSegundos()) return null
  if (tipo === 'refresh' && revogados.has(token)) return null
  if (tipo === 'refresh' && (conteudo.jti ?? 0) <= (sessoesEncerradasAte.get(Number(conteudo.sub)) ?? 0)) return null

  return conteudo
}

/** Token do cabeçalho `Authorization: Bearer <token>`, se vier nesse formato. */
export function tokenDoCabecalho(request: Request): string | null {
  const [, token] = /^Bearer\s+(\S+)$/.exec(request.headers.get('Authorization') ?? '') ?? []

  return token ?? null
}

export function revogarRefreshToken(token: string): void {
  revogados.add(token)
}

export function buscarUsuarioPorCredenciais(email: string, senha: string): UserDto | null {
  const usuario = USUARIOS.find((item) => item.email === email.trim().toLowerCase() && item.senha === senha)

  return usuario ? semSenha(usuario) : null
}

/** Usuário pelo e-mail, sem olhar a senha (recuperação de senha). */
export function buscarUsuarioPorEmail(email: string): UserDto | null {
  const usuario = USUARIOS.find((item) => item.email === email.trim().toLowerCase())

  return usuario ? semSenha(usuario) : null
}

/**
 * Troca a senha de um usuário (fim da recuperação de senha) e, como o auth-service, encerra as
 * sessões dele: os refresh tokens já emitidos deixam de valer. Volta à da semente em `reiniciarSessoes`.
 */
export function definirSenha(email: string, senha: string): boolean {
  const usuario = USUARIOS.find((item) => item.email === email.trim().toLowerCase())
  if (!usuario) return false

  usuario.senha = senha
  sessoesEncerradasAte.set(usuario.id, sequencia)
  return true
}

export function buscarUsuarioPorId(id: number): UserDto | null {
  const usuario = USUARIOS.find((item) => item.id === id)

  return usuario ? semSenha(usuario) : null
}

function semSenha(usuario: UsuarioDoMock): UserDto {
  const dto: Partial<UsuarioDoMock> = { ...usuario }
  delete dto.senha

  return dto as UserDto
}

export function ehAdmin(usuario: UserDto): boolean {
  return usuario.roles.includes('admin')
}

export function listarUsuarios(limite: number, deslocamento: number): { users: UserDto[]; total: number } {
  return { users: USUARIOS.slice(deslocamento, deslocamento + limite).map(semSenha), total: USUARIOS.length }
}

export function usuarioJaExiste(username: string, email: string): boolean {
  return USUARIOS.some((item) => item.username === username || item.email === email)
}

export function cadastrarUsuario(dados: Pick<UserDto, 'username' | 'email' | 'roles'> & { senha: string }): UserDto {
  const agora = new Date().toISOString()
  const usuario: UsuarioDoMock = {
    ...dados,
    id: Math.max(0, ...USUARIOS.map((item) => item.id)) + 1,
    status: 'active',
    created_at: agora,
    updated_at: agora,
  }
  USUARIOS.push(usuario)

  return semSenha(usuario)
}

/**
 * Troca status ou senha; devolve o usuário atualizado ou `null` se o id não existe. Com
 * `encerrarSessoes`, os refresh tokens já emitidos para ele deixam de valer (senha trocada
 * pelo admin para outro usuário, como no auth-service).
 */
export function atualizarUsuario(
  id: number,
  mudancas: Partial<Pick<UsuarioDoMock, 'status' | 'senha'>>,
  encerrarSessoes = false,
): UserDto | null {
  const usuario = USUARIOS.find((item) => item.id === id)
  if (!usuario) return null

  Object.assign(usuario, mudancas, { updated_at: new Date().toISOString() })
  if (encerrarSessoes) sessoesEncerradasAte.set(usuario.id, sequencia)

  return semSenha(usuario)
}

/** Esquece os logouts e as sessões encerradas e volta à semente (senhas, status e cadastros). */
export function reiniciarSessoes(): void {
  revogados.clear()
  sessoesEncerradasAte.clear()
  USUARIOS = semente()
}
