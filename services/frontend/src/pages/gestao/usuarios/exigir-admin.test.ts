import { QueryClient } from '@tanstack/react-query'
import { isRedirect } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { entrar } from '../../../api/services/auth/entrar.ts'
import { SENHA_DO_MOCK } from '../../../mocks/usuarios.ts'
import { exigirAdmin } from './exigir-admin.ts'

function contexto() {
  return { context: { queryClient: new QueryClient() } }
}

describe('exigirAdmin', () => {
  it('deixa o admin entrar', async () => {
    await entrar({ email: 'admin@mdca.org', senha: SENHA_DO_MOCK })

    await expect(exigirAdmin(contexto())).resolves.toBeUndefined()
  })

  it('usuário da gestão sem papel de admin volta para a visão geral', async () => {
    await entrar({ email: 'projetos@mdca.org', senha: SENHA_DO_MOCK })

    const motivo: unknown = await exigirAdmin(contexto()).catch((erro: unknown) => erro)

    expect(isRedirect(motivo)).toBe(true)
    expect(isRedirect(motivo) && motivo.options).toMatchObject({ to: '/gestao/visao-geral' })
  })
})
