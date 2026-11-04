import { QueryClient } from '@tanstack/react-query'
import { isRedirect } from '@tanstack/react-router'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { gravarSessao } from '../api/client/sessao.ts'
import { entrar } from '../api/services/auth/entrar.ts'
import { servidor } from '../mocks/node.ts'
import { SENHA_DO_MOCK } from '../mocks/usuarios.ts'
import { exigirSessao } from './exigir-sessao.ts'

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
