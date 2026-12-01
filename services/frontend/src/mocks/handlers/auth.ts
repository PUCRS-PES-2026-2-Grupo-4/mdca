import { http, HttpResponse, type RequestHandler } from 'msw'
import type {
  SmtpSecurityDto,
  SmtpSettingsDto,
  UserDto,
  UserRoleDto,
  UserStatusDto,
} from '../../api/services/auth/contrato.ts'
import {
  CODIGO_DO_MOCK,
  conferirCaptcha,
  conferirCodigo,
  consumirToken,
  criarDesafio,
  emitirCodigo,
  gravarSmtp,
  lerSmtp,
  registrarPedido,
  VALIDADE_DO_TOKEN_EM_SEGUNDOS,
} from '../recuperacao-de-senha.ts'
import {
  atualizarUsuario,
  buscarUsuarioPorCredenciais,
  buscarUsuarioPorEmail,
  buscarUsuarioPorId,
  cadastrarUsuario,
  criarToken,
  definirSenha,
  ehAdmin,
  listarUsuarios,
  MENSAGEM_USUARIO_INATIVO,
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

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : ''
}

/** Dono do access token do cabeçalho, ou a resposta de erro (401) se não houver. */
function usuarioDaRequisicao(request: Request): UserDto | Response {
  const token = tokenDoCabecalho(request)
  if (!token) return erro(401, 'Authorization header inválido.')

  const conteudo = tokenValido(token, 'access')
  const usuario = conteudo && buscarUsuarioPorId(Number(conteudo.sub))

  return usuario ?? erro(401, 'Token inválido.')
}

/**
 * Só admin passa: devolve o usuário, ou a resposta de erro (401 sem sessão, 403 sem o papel).
 * `acao` completa a mensagem do 403, como no auth-service.
 */
function exigirAdmin(request: Request, acao = 'gerenciar as configurações de e-mail'): UserDto | Response {
  const usuario = usuarioDaRequisicao(request)
  if (usuario instanceof Response) return usuario
  if (!ehAdmin(usuario)) return erro(403, `Acesso negado. Apenas administradores podem ${acao}.`)

  return usuario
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
  const usuario = usuarioDaRequisicao(request)

  return usuario instanceof Response ? usuario : HttpResponse.json(usuario)
})

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Avisa no console do navegador o que o auth-service mandaria por e-mail. Nos testes (Node), fica quieto. */
function avisarNoNavegador(mensagem: string): void {
  if (typeof window !== 'undefined') console.info(`[mock] ${mensagem}`)
}

/** GET /password-reset/challenge — desafio ALTCHA que o widget resolve. */
const desafio = http.get(rotaDeAuth('/password-reset/challenge'), async () =>
  HttpResponse.json(await criarDesafio(), { headers: { 'Cache-Control': 'no-store' } }),
)

/** POST /password-reset/request — mesma resposta exista ou não o e-mail; 429 antes da hora. */
const pedirCodigo = http.post(rotaDeAuth('/password-reset/request'), async ({ request }) => {
  const corpo = await corpoDe(request)
  if (!corpo) return erro(400, 'Corpo da requisição inválido.')

  const email = texto(corpo.email).trim().toLowerCase()
  if (!EMAIL.test(email)) return erro(400, 'Informe um e-mail válido.')
  if (!(await conferirCaptcha(texto(corpo.altcha)))) return erro(400, 'Captcha inválido ou expirado.')

  const pedido = registrarPedido(email)
  if ('bloqueado' in pedido) {
    return HttpResponse.json(
      { error: 'Aguarde antes de solicitar um novo código.', retry_after_seconds: pedido.bloqueado },
      { status: 429, headers: { 'Retry-After': String(pedido.bloqueado) } },
    )
  }

  if (buscarUsuarioPorEmail(email)) {
    emitirCodigo(email)
    avisarNoNavegador(`Código de recuperação para ${email}: ${CODIGO_DO_MOCK}`)
  } else {
    avisarNoNavegador(`${email} não está cadastrado: nenhum código foi enviado.`)
  }

  return HttpResponse.json(
    {
      message: 'Se o e-mail estiver cadastrado, enviaremos um código de verificação.',
      retry_after_seconds: pedido.aguardar,
    },
    { status: 202 },
  )
})

/** POST /password-reset/verify — código certo vira token de redefinição. */
const verificarCodigo = http.post(rotaDeAuth('/password-reset/verify'), async ({ request }) => {
  const corpo = await corpoDe(request)
  if (!corpo) return erro(400, 'Corpo da requisição inválido.')

  const token = conferirCodigo(texto(corpo.email).trim().toLowerCase(), texto(corpo.code))
  if (!token) return erro(400, 'Código inválido ou expirado.')

  return HttpResponse.json({ reset_token: token, expires_in: VALIDADE_DO_TOKEN_EM_SEGUNDOS })
})

/** POST /password-reset/confirm — grava a senha nova. */
const confirmarSenha = http.post(rotaDeAuth('/password-reset/confirm'), async ({ request }) => {
  const corpo = await corpoDe(request)
  if (!corpo) return erro(400, 'Corpo da requisição inválido.')

  // Como no auth-service: tamanho em bytes (UTF-8), conferido antes do token (que não se gasta).
  const senha = texto(corpo.password)
  const bytes = new TextEncoder().encode(senha).length
  if (bytes < 6) return erro(400, 'Senha deve ter pelo menos 6 caracteres.')
  if (bytes > 72) return erro(400, 'Senha deve ter no máximo 72 bytes.')

  const email = consumirToken(texto(corpo.reset_token))
  if (!email || !definirSenha(email, senha)) {
    return erro(400, 'Solicitação de redefinição inválida ou expirada. Solicite um novo código.')
  }

  return HttpResponse.json({ message: 'Senha redefinida com sucesso.' })
})

const SEGURANCAS: SmtpSecurityDto[] = ['starttls', 'tls', 'none']

function smtpParaDto(): SmtpSettingsDto {
  const atual = lerSmtp()
  if (!atual) {
    return {
      configured: false,
      host: '',
      // O auth-service manda a porta zerada enquanto não há configuração.
      port: 0,
      security: 'starttls',
      username: '',
      from_email: '',
      from_name: '',
      password_set: false,
      updated_at: null,
    }
  }

  const { password, ...resto } = atual
  return { ...resto, password_set: password !== '' }
}

/** GET /settings/smtp (só admin). */
const obterSmtp = http.get(rotaDeAuth('/settings/smtp'), ({ request }) => {
  const admin = exigirAdmin(request)
  if (admin instanceof Response) return admin

  return HttpResponse.json(smtpParaDto())
})

/** PUT /settings/smtp (só admin). Senha vazia mantém a guardada. */
const salvarSmtp = http.put(rotaDeAuth('/settings/smtp'), async ({ request }) => {
  const admin = exigirAdmin(request)
  if (admin instanceof Response) return admin

  const corpo = await corpoDe(request)
  if (!corpo) return erro(400, 'Corpo da requisição inválido.')

  const host = texto(corpo.host).trim()
  const porta = Number(corpo.port)
  const seguranca = texto(corpo.security).trim().toLowerCase() as SmtpSecurityDto
  const remetente = texto(corpo.from_email).trim()
  const campos = [corpo.host, corpo.username, corpo.password, corpo.from_email, corpo.from_name, corpo.security]
  if (campos.some((campo) => /[\r\n]/.test(texto(campo)))) {
    return erro(400, 'Os campos não podem conter quebras de linha.')
  }
  if (!host) return erro(400, 'Servidor SMTP (host) é obrigatório.')
  if (/[ /\\]/.test(host)) return erro(400, 'Servidor SMTP (host) inválido.')
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) return erro(400, 'Porta deve estar entre 1 e 65535.')
  if (!SEGURANCAS.includes(seguranca)) return erro(400, 'Segurança inválida. Valores permitidos: starttls, tls, none')
  if (!EMAIL.test(remetente)) return erro(400, 'E-mail do remetente inválido.')

  const senha = texto(corpo.password)
  gravarSmtp({
    configured: true,
    host,
    port: porta,
    security: seguranca,
    username: texto(corpo.username).trim(),
    password: senha || (lerSmtp()?.password ?? ''),
    from_email: remetente,
    from_name: texto(corpo.from_name).trim(),
    updated_at: new Date().toISOString(),
  })

  return HttpResponse.json(smtpParaDto())
})

/** POST /settings/smtp/test (só admin). Host terminado em `.invalid` simula o servidor SMTP fora do ar (502). */
const testarSmtp = http.post(rotaDeAuth('/settings/smtp/test'), ({ request }) => {
  const admin = exigirAdmin(request)
  if (admin instanceof Response) return admin

  const atual = lerSmtp()
  if (!atual) return erro(400, 'Configure o servidor SMTP antes de enviar um e-mail de teste.')
  if (atual.host.endsWith('.invalid')) {
    return erro(502, `Falha ao enviar e-mail: dial tcp ${atual.host}:${atual.port}: no such host`)
  }

  avisarNoNavegador(`E-mail de teste "enviado" para ${admin.email} via ${atual.host}:${atual.port}.`)
  return HttpResponse.json({ message: `E-mail de teste enviado para ${admin.email}.` })
})

const PAPEIS: readonly UserRoleDto[] = ['finance', 'management', 'admin']
const STATUS: readonly UserStatusDto[] = ['active', 'inactive', 'banned']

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
  if (new TextEncoder().encode(senha).length > 72) return erro(400, 'Senha deve ter no máximo 72 bytes.')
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
  if (Number(params.id) === admin.id && novo !== 'active') {
    return erro(400, 'Você não pode desativar a própria conta.')
  }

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
  if (new TextEncoder().encode(senha).length > 72) return erro(400, 'Senha deve ter no máximo 72 bytes.')

  // Como no auth-service: trocar a senha de outro usuário revoga o refresh token dele; a do próprio admin fica.
  const id = Number(params.id)
  const usuario = atualizarUsuario(id, { senha }, id !== admin.id)
  if (!usuario) return erro(404, 'Usuário não encontrado.')

  return HttpResponse.json({ message: 'Senha do usuário atualizada com sucesso.', user: usuario })
})

/** Último das rotas de auth: o que o mock ainda não implementa. */
const naoImplementada = http.all(rotaDeAuth('/*'), ({ request }) =>
  erro(501, `Rota não implementada no mock: ${request.method} ${new URL(request.url).pathname}`),
)

export const auth: RequestHandler[] = [
  login,
  refresh,
  logout,
  me,
  desafio,
  pedirCodigo,
  verificarCodigo,
  confirmarSenha,
  obterSmtp,
  salvarSmtp,
  testarSmtp,
  register,
  users,
  status,
  password,
  naoImplementada,
]
