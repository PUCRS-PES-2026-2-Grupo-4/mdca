import { afterEach, describe, expect, it, vi } from 'vitest'
import { CODIGO_DO_MOCK, resolverDesafio, type DesafioAltcha } from '../recuperacao-de-senha.ts'
import { servidor } from '../node.ts'
import { criarToken, lerToken, MENSAGEM_USUARIO_INATIVO, SENHA_DO_MOCK, tokenValido } from '../usuarios.ts'
import { exigirToken } from './exigir-token.ts'

const AUTH = 'http://localhost/api/auth'
const FINANCEIRO = 'http://localhost/api/financeiro'

function post(caminho: string, corpo: unknown) {
  return fetch(`${AUTH}${caminho}`, { method: 'POST', body: JSON.stringify(corpo) })
}

async function logar(email = 'admin@mdca.org') {
  const resposta = await post('/login', { email, password: SENHA_DO_MOCK })

  return (await resposta.json()) as { access_token: string; refresh_token: string }
}

describe('mock do auth-service', () => {
  it('login devolve access e refresh token do usuário', async () => {
    const tokens = await logar('projetos@mdca.org')

    expect(lerToken(tokens.access_token)).toMatchObject({ sub: '3', type: 'access' })
    expect(lerToken(tokens.refresh_token)).toMatchObject({ sub: '3', type: 'refresh' })
  })

  it('login valida o corpo e as credenciais', async () => {
    expect((await post('/login', { email: 'admin@mdca.org' })).status).toBe(400)

    const resposta = await post('/login', { email: 'admin@mdca.org', password: 'errada' })
    expect(resposta.status).toBe(401)
    expect(await resposta.json()).toEqual({ error: 'Credenciais inválidas.' })
  })

  it('me exige o access token', async () => {
    const tokens = await logar()

    const ok = await fetch(`${AUTH}/me`, { headers: { Authorization: `Bearer ${tokens.access_token}` } })
    expect(await ok.json()).toMatchObject({ id: 1, username: 'admin', roles: ['admin'], status: 'active' })

    expect((await fetch(`${AUTH}/me`)).status).toBe(401)
    const comRefresh = await fetch(`${AUTH}/me`, { headers: { Authorization: `Bearer ${tokens.refresh_token}` } })
    expect(comRefresh.status).toBe(401)
  })

  it('refresh troca o refresh token por um access token, até o logout', async () => {
    const tokens = await logar()

    const renovado = await post('/refresh', { refresh_token: tokens.refresh_token })
    expect(renovado.status).toBe(200)
    expect(tokenValido(((await renovado.json()) as { access_token: string }).access_token, 'access')).not.toBeNull()

    expect((await post('/refresh', { refresh_token: tokens.access_token })).status).toBe(401)

    expect((await post('/logout', { refresh_token: tokens.refresh_token })).status).toBe(200)
    expect((await post('/refresh', { refresh_token: tokens.refresh_token })).status).toBe(401)
  })

  it('login de usuário inativo ou banido responde 401, sem revelar o status com a senha errada', async () => {
    for (const email of ['inativo@mdca.org', 'banido@mdca.org']) {
      const resposta = await post('/login', { email, password: SENHA_DO_MOCK })
      expect(resposta.status).toBe(401)
      expect(await resposta.json()).toEqual({ error: MENSAGEM_USUARIO_INATIVO })

      const senhaErrada = await post('/login', { email, password: 'errada' })
      expect(await senhaErrada.json()).toEqual({ error: 'Credenciais inválidas.' })
    }
  })

  it('refresh de usuário inativo ou banido responde 401 e revoga o refresh token', async () => {
    for (const id of [4, 5]) {
      const refreshToken = criarToken(id, 'refresh')

      const resposta = await post('/refresh', { refresh_token: refreshToken })
      expect(resposta.status).toBe(401)
      expect(await resposta.json()).toEqual({ error: MENSAGEM_USUARIO_INATIVO })
      expect(tokenValido(refreshToken, 'refresh')).toBeNull()
    }
  })

  it('me continua informando o status do usuário inativo', async () => {
    const access = criarToken(4, 'access')

    const resposta = await fetch(`${AUTH}/me`, { headers: { Authorization: `Bearer ${access}` } })
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toMatchObject({ id: 4, status: 'inactive' })
  })

  it('rota de auth que o mock não cobre responde 501', async () => {
    const resposta = await fetch(`${AUTH}/users/1/role`, { method: 'PATCH', body: '{}' })

    expect(resposta.status).toBe(501)
  })
})

describe('exigirToken', () => {
  it('financeiro responde 401 sem token ou com token vencido, e passa com token válido', async () => {
    servidor.use(exigirToken)

    expect((await fetch(`${FINANCEIRO}/today`)).status).toBe(401)

    const vencido = criarToken(1, 'access', -10)
    const comVencido = await fetch(`${FINANCEIRO}/today`, { headers: { Authorization: `Bearer ${vencido}` } })
    expect(comVencido.status).toBe(401)
    expect(await comVencido.json()).toEqual({ error: 'Token expirado.' })

    const valido = criarToken(1, 'access')
    const comValido = await fetch(`${FINANCEIRO}/today`, { headers: { Authorization: `Bearer ${valido}` } })
    expect(comValido.status).toBe(200)
  })
})

describe('mock da recuperação de senha', () => {
  afterEach(() => vi.useRealTimers())

  async function pedir(email: string) {
    const desafio = (await (await fetch(`${AUTH}/password-reset/challenge`)).json()) as DesafioAltcha

    return post('/password-reset/request', { email, altcha: await resolverDesafio(desafio) })
  }

  it('o desafio é um ALTCHA clássico, resolvível', async () => {
    const desafio = (await (await fetch(`${AUTH}/password-reset/challenge`)).json()) as DesafioAltcha

    expect(desafio).toMatchObject({ algorithm: 'SHA-256', maxnumber: 1000 })
    expect(desafio.salt).toMatch(/\?expires=\d+$/)
    expect(desafio.challenge).toMatch(/^[0-9a-f]{64}$/)
    await expect(resolverDesafio(desafio)).resolves.toBeTruthy()
  })

  it('a espera entre pedidos cresce, e o 429 traz Retry-After', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-26T12:00:00Z'))

    expect(await (await pedir('admin@mdca.org')).json()).toMatchObject({ retry_after_seconds: 60 })

    const cedo = await pedir('admin@mdca.org')
    expect(cedo.status).toBe(429)
    expect(cedo.headers.get('Retry-After')).toBe('60')
    expect(await cedo.json()).toMatchObject({ retry_after_seconds: 60 })

    vi.setSystemTime(new Date('2026-11-26T12:01:00Z'))
    expect(await (await pedir('admin@mdca.org')).json()).toMatchObject({ retry_after_seconds: 300 })
  })
})

describe('mock da recuperação de senha segue o auth-service', () => {
  afterEach(() => vi.useRealTimers())

  async function pedir(email: string) {
    const desafio = (await (await fetch(`${AUTH}/password-reset/challenge`)).json()) as DesafioAltcha

    return post('/password-reset/request', { email, altcha: await resolverDesafio(desafio) })
  }

  async function tokenDeRedefinicao(email = 'projetos@mdca.org'): Promise<string> {
    await pedir(email)
    const resposta = await post('/password-reset/verify', { email, code: CODIGO_DO_MOCK })

    return ((await resposta.json()) as { reset_token: string }).reset_token
  }

  it('desafio não vai para cache', async () => {
    const resposta = await fetch(`${AUTH}/password-reset/challenge`)

    expect(resposta.headers.get('Cache-Control')).toBe('no-store')
  })

  it('mensagens e formato de erro do contrato', async () => {
    const semEmail = await post('/password-reset/request', { email: 'ana', altcha: 'x' })
    expect(semEmail.status).toBe(400)
    expect(await semEmail.json()).toEqual({ error: 'Informe um e-mail válido.' })

    const semCaptcha = await post('/password-reset/request', { email: 'ana@mdca.org', altcha: 'x' })
    expect(await semCaptcha.json()).toEqual({ error: 'Captcha inválido ou expirado.' })

    const aceito = await pedir('ana@mdca.org')
    expect(aceito.status).toBe(202)
    expect(await aceito.json()).toEqual({
      message: 'Se o e-mail estiver cadastrado, enviaremos um código de verificação.',
      retry_after_seconds: 60,
    })

    const cedo = await pedir('ana@mdca.org')
    expect(await cedo.json()).toMatchObject({ error: 'Aguarde antes de solicitar um novo código.' })
  })

  it('o código vale 10 minutos', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-26T12:00:00Z'))
    await pedir('admin@mdca.org')

    vi.setSystemTime(new Date('2026-11-26T12:10:00Z'))
    const vencido = await post('/password-reset/verify', { email: 'admin@mdca.org', code: CODIGO_DO_MOCK })
    expect(vencido.status).toBe(400)
    expect(await vencido.json()).toEqual({ error: 'Código inválido ou expirado.' })
  })

  it('o código chega com espaços em volta e ainda vale (o servidor faz trim)', async () => {
    await pedir('admin@mdca.org')

    const resposta = await post('/password-reset/verify', { email: ' ADMIN@mdca.org ', code: ` ${CODIGO_DO_MOCK} ` })
    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toMatchObject({ expires_in: 600 })
  })

  it('um novo pedido apaga o token de redefinição pendente', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-26T12:00:00Z'))
    const token = await tokenDeRedefinicao()

    vi.setSystemTime(new Date('2026-11-26T12:01:00Z'))
    expect((await pedir('projetos@mdca.org')).status).toBe(202)

    const resposta = await post('/password-reset/confirm', { reset_token: token, password: 'nova-senha' })
    expect(resposta.status).toBe(400)
    expect(await resposta.json()).toEqual({
      error: 'Solicitação de redefinição inválida ou expirada. Solicite um novo código.',
    })
  })

  it('senha curta ou acima de 72 bytes é 400 sem gastar o token', async () => {
    const token = await tokenDeRedefinicao()

    const curta = await post('/password-reset/confirm', { reset_token: token, password: '12345' })
    expect(await curta.json()).toEqual({ error: 'Senha deve ter pelo menos 6 caracteres.' })
    const longa = await post('/password-reset/confirm', { reset_token: token, password: 'ç'.repeat(37) })
    expect(longa.status).toBe(400)
    expect(await longa.json()).toEqual({ error: 'Senha deve ter no máximo 72 bytes.' })

    expect((await post('/password-reset/confirm', { reset_token: token, password: 'a'.repeat(72) })).status).toBe(200)
  })

  it('redefinir a senha encerra as sessões do usuário, mas não as dos outros', async () => {
    const dele = await logar('projetos@mdca.org')
    const doAdmin = await logar('admin@mdca.org')

    await post('/password-reset/confirm', { reset_token: await tokenDeRedefinicao(), password: 'nova-senha' })

    expect((await post('/refresh', { refresh_token: dele.refresh_token })).status).toBe(401)
    expect((await post('/refresh', { refresh_token: doAdmin.refresh_token })).status).toBe(200)

    const depois = (await (await post('/login', { email: 'projetos@mdca.org', password: 'nova-senha' })).json()) as {
      refresh_token: string
    }
    expect((await post('/refresh', { refresh_token: depois.refresh_token })).status).toBe(200)
  })
})

describe('mock das configurações de SMTP segue o auth-service', () => {
  async function comAdmin(metodo: string, caminho: string, corpo?: unknown) {
    const { access_token } = await logar()

    return fetch(`${AUTH}${caminho}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${access_token}` },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
  }

  const VALIDO = {
    host: 'smtp.mdca.org',
    port: 587,
    security: 'starttls',
    username: 'avisos',
    password: 'segredo',
    from_email: 'avisos@mdca.org',
    from_name: 'MDCA',
  }

  it('sem configuração: porta zerada, starttls e updated_at nulo', async () => {
    expect(await (await comAdmin('GET', '/settings/smtp')).json()).toEqual({
      configured: false,
      host: '',
      port: 0,
      security: 'starttls',
      username: '',
      from_email: '',
      from_name: '',
      password_set: false,
      updated_at: null,
    })
  })

  it('PUT valida como o servidor', async () => {
    const casos: [object, string][] = [
      [{ host: '  ' }, 'Servidor SMTP (host) é obrigatório.'],
      [{ host: 'smtp mdca.org' }, 'Servidor SMTP (host) inválido.'],
      [{ host: 'smtp.mdca.org/x' }, 'Servidor SMTP (host) inválido.'],
      [{ port: 0 }, 'Porta deve estar entre 1 e 65535.'],
      [{ port: 65536 }, 'Porta deve estar entre 1 e 65535.'],
      [{ security: 'ssl' }, 'Segurança inválida. Valores permitidos: starttls, tls, none'],
      [{ from_email: 'avisos' }, 'E-mail do remetente inválido.'],
      [{ from_name: 'MDCA\r\nBcc: x@y.z' }, 'Os campos não podem conter quebras de linha.'],
    ]

    for (const [mudanca, mensagem] of casos) {
      const resposta = await comAdmin('PUT', '/settings/smtp', { ...VALIDO, ...mudanca })
      expect(resposta.status, mensagem).toBe(400)
      expect(await resposta.json()).toEqual({ error: mensagem })
    }
  })

  it('PUT aceita a segurança em maiúsculas e nunca devolve a senha', async () => {
    const corpo = await (await comAdmin('PUT', '/settings/smtp', { ...VALIDO, security: ' TLS ' })).json()

    expect(corpo).toMatchObject({ configured: true, security: 'tls', password_set: true })
    expect(corpo).not.toHaveProperty('password')
  })

  it('403 para quem não é admin, com o formato de erro do contrato', async () => {
    const { access_token } = await logar('financeiro@mdca.org')
    const resposta = await fetch(`${AUTH}/settings/smtp`, { headers: { Authorization: `Bearer ${access_token}` } })

    expect(resposta.status).toBe(403)
    expect(await resposta.json()).toEqual({
      error: 'Acesso negado. Apenas administradores podem gerenciar as configurações de e-mail.',
    })
  })

  it('teste: 400 sem configuração, 502 com "Falha ao enviar e-mail:"', async () => {
    const sem = await comAdmin('POST', '/settings/smtp/test')
    expect(sem.status).toBe(400)

    await comAdmin('PUT', '/settings/smtp', { ...VALIDO, host: 'smtp.mdca.invalid' })
    const falha = await comAdmin('POST', '/settings/smtp/test')
    expect(falha.status).toBe(502)
    expect(((await falha.json()) as { error: string }).error).toMatch(/^Falha ao enviar e-mail: /)
  })
})
