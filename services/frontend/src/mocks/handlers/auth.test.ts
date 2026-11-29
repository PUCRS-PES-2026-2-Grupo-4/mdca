import { describe, expect, it } from 'vitest'
import { servidor } from '../node.ts'
import { criarToken, lerToken, SENHA_DO_MOCK, tokenValido } from '../usuarios.ts'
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
