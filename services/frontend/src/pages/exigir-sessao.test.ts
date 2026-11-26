import { QueryClient } from '@tanstack/react-query'
import { isRedirect } from '@tanstack/react-router'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { gravarSessao } from '../api/client/sessao.ts'
import { entrar } from '../api/services/auth/entrar.ts'
import { servidor } from '../mocks/node.ts'
import { SENHA_DO_MOCK } from '../mocks/usuarios.ts'
import { ehTelaPublica, exigirPapel, exigirSessao, sairSeLogado } from './exigir-sessao.ts'

function contexto(href = '/financeiro/lancamentos?mes=2026-08') {
  return { context: { queryClient: new QueryClient() }, location: { href } }
}

/** Para onde a guarda mandou, ou `null` se deixou passar. */
async function destinoDe(guarda: Promise<void>): Promise<unknown> {
  const motivo: unknown = await guarda.then(
    () => null,
    (erro: unknown) => erro,
  )
  if (motivo === null) return null
  if (!isRedirect(motivo)) throw motivo

  return motivo.options
}

describe('exigirSessao', () => {
  it('sem sessão manda para o login, guardando a URL pedida', async () => {
    expect(await destinoDe(exigirSessao('financeiro')(contexto()))).toMatchObject({
      to: '/login',
      search: { redirect: '/financeiro/lancamentos?mes=2026-08' },
    })
  })

  it('deixa entrar quem tem papel para o módulo', async () => {
    await entrar({ email: 'financeiro@mdca.org', senha: SENHA_DO_MOCK })

    expect(await destinoDe(exigirSessao('financeiro')(contexto()))).toBeNull()
  })

  it('quem não tem papel para o módulo vai para o módulo que tem', async () => {
    await entrar({ email: 'financeiro@mdca.org', senha: SENHA_DO_MOCK })

    expect(await destinoDe(exigirSessao('gestao')(contexto('/gestao/projetos')))).toMatchObject({
      to: '/financeiro/visao-geral',
    })
  })

  it('administrador entra nos dois', async () => {
    await entrar({ email: 'admin@mdca.org', senha: SENHA_DO_MOCK })

    expect(await destinoDe(exigirSessao('financeiro')(contexto()))).toBeNull()
    expect(await destinoDe(exigirSessao('gestao')(contexto('/gestao')))).toBeNull()
  })

  it('sessão que o servidor não aceita mais manda para o login', async () => {
    gravarSessao({ accessToken: 'lixo', refreshToken: 'lixo' })

    expect(await destinoDe(exigirSessao('financeiro')(contexto()))).toMatchObject({ to: '/login' })
  })

  it('auth-service com erro não vira redirecionamento: a rota mostra o erro', async () => {
    await entrar({ email: 'admin@mdca.org', senha: SENHA_DO_MOCK })
    servidor.use(http.get('http://localhost/api/auth/me', () => HttpResponse.json({ error: 'Caiu.' }, { status: 500 })))

    await expect(exigirSessao('financeiro')(contexto())).rejects.toMatchObject({ status: 500 })
  })
})

describe('exigirPapel', () => {
  const EMAIL = '/gestao/configuracoes/email'

  it('sem sessão manda para o login, guardando a URL pedida', async () => {
    expect(await destinoDe(exigirPapel('admin')(contexto(EMAIL)))).toMatchObject({
      to: '/login',
      search: { redirect: EMAIL },
    })
  })

  it('deixa entrar quem tem o papel', async () => {
    await entrar({ email: 'admin@mdca.org', senha: SENHA_DO_MOCK })

    expect(await destinoDe(exigirPapel('admin')(contexto(EMAIL)))).toBeNull()
  })

  it('quem não tem o papel volta para o início do seu módulo', async () => {
    await entrar({ email: 'projetos@mdca.org', senha: SENHA_DO_MOCK })

    expect(await destinoDe(exigirPapel('admin')(contexto(EMAIL)))).toMatchObject({ to: '/gestao/visao-geral' })
  })

  it('sessão que o servidor não aceita mais manda para o login', async () => {
    gravarSessao({ accessToken: 'lixo', refreshToken: 'lixo' })

    expect(await destinoDe(exigirPapel('admin')(contexto(EMAIL)))).toMatchObject({ to: '/login' })
  })
})

describe('sairSeLogado', () => {
  it('sem sessão, ou com uma que não vale mais, deixa ficar', async () => {
    expect(await destinoDe(sairSeLogado(contexto()))).toBeNull()

    gravarSessao({ accessToken: 'lixo', refreshToken: 'lixo' })
    expect(await destinoDe(sairSeLogado(contexto()))).toBeNull()
  })

  it('quem está logado vai para o seu módulo', async () => {
    await entrar({ email: 'financeiro@mdca.org', senha: SENHA_DO_MOCK })

    expect(await destinoDe(sairSeLogado(contexto()))).toMatchObject({ to: '/financeiro/visao-geral' })
  })
})

describe('ehTelaPublica', () => {
  it('login e recuperação de senha, com ou sem barra no fim', () => {
    expect(ehTelaPublica('/login')).toBe(true)
    expect(ehTelaPublica('/recuperar-senha')).toBe(true)
    expect(ehTelaPublica('/recuperar-senha/')).toBe(true)
    expect(ehTelaPublica('/login/')).toBe(true)
  })

  it('o resto não é', () => {
    expect(ehTelaPublica('/')).toBe(false)
    expect(ehTelaPublica('/gestao/configuracoes/email')).toBe(false)
    expect(ehTelaPublica('/recuperar-senha-x')).toBe(false)
    expect(ehTelaPublica('/financeiro/login')).toBe(false)
  })
})
