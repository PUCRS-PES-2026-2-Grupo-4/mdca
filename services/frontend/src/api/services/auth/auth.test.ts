import { describe, expect, it } from 'vitest'
import { lerSessao } from '../../client/sessao.ts'
import { SENHA_DO_MOCK } from '../../../mocks/usuarios.ts'
import { entrar } from './entrar.ts'
import { obterUsuario, usuarioQueryOptions } from './obter-usuario.ts'
import { sair } from './sair.ts'

const FINANCEIRO = { email: 'financeiro@mdca.org', senha: SENHA_DO_MOCK }

describe('entrar', () => {
  it('abre a sessão com os dois tokens', async () => {
    await entrar(FINANCEIRO)

    const sessao = lerSessao()
    expect(sessao?.accessToken).toBeTruthy()
    expect(sessao?.refreshToken).toBeTruthy()
    expect(sessao?.accessToken).not.toBe(sessao?.refreshToken)
  })

  it('senha errada é 401 e não abre sessão', async () => {
    await expect(entrar({ ...FINANCEIRO, senha: 'errada' })).rejects.toMatchObject({
      status: 401,
      message: 'Credenciais inválidas.',
    })
    expect(lerSessao()).toBeNull()
  })
})

describe('obterUsuario', () => {
  it('devolve o dono da sessão com os papéis em português', async () => {
    await entrar(FINANCEIRO)

    expect(await obterUsuario()).toEqual({
      id: 2,
      nome: 'financeiro',
      email: 'financeiro@mdca.org',
      papeis: ['financeiro'],
      status: 'ativo',
    })
  })

  it('sem sessão é 401', async () => {
    await expect(obterUsuario()).rejects.toMatchObject({ status: 401 })
  })

  it('fica fora das chaves do financeiro', () => {
    expect(usuarioQueryOptions().queryKey).toEqual(['auth', 'usuario'])
  })
})

describe('sair', () => {
  it('apaga a sessão e invalida o refresh token no servidor', async () => {
    await entrar(FINANCEIRO)
    const refreshToken = lerSessao()!.refreshToken

    await sair()

    expect(lerSessao()).toBeNull()
    const resposta = await fetch('http://localhost/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
    expect(resposta.status).toBe(401)
  })

  it('sem sessão não chama o servidor', async () => {
    await expect(sair()).resolves.toBeUndefined()
  })
})
