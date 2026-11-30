// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, createRootRouteWithContext, createRoute, createRouter } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aoEncerrarSessao } from './api/client/sessao.ts'
import { entrar } from './api/services/auth/entrar.ts'
import { usuarioQueryOptions } from './api/services/auth/obter-usuario.ts'
import { SENHA_DO_MOCK } from './mocks/usuarios.ts'
import { exigirSessao } from './pages/exigir-sessao.ts'
import type { RouterContext } from './root-route.tsx'
import { protegidaPor, tratarFimDaSessao } from './sessao-encerrada.ts'

// Mesmas guardas e marcas das rotas do app, numa árvore mínima: a árvore inteira traz telas que
// importam Web Components, que não carregam aqui.
const raiz = createRootRouteWithContext<RouterContext>()()
const financeiro = createRoute({ getParentRoute: () => raiz, path: 'financeiro', ...protegidaPor(exigirSessao('financeiro')) })
const gestao = createRoute({ getParentRoute: () => raiz, path: 'gestao', ...protegidaPor(exigirSessao('gestao')) })
const arvore = raiz.addChildren([
  createRoute({ getParentRoute: () => raiz, path: 'login' }),
  financeiro.addChildren([createRoute({ getParentRoute: () => financeiro, path: 'visao-geral' })]),
  gestao.addChildren([createRoute({ getParentRoute: () => gestao, path: 'visao-geral' })]),
])

const CHAVE = 'mdca:sessao'

let desligar = () => {}

afterEach(() => {
  desligar()
  localStorage.clear()
})

describe('sessão trocada em outra aba (de ponta a ponta)', () => {
  it('login de novo com outro usuário: a aba roda as guardas e vai aonde o usuário novo pode ir', async () => {
    await entrar({ email: 'financeiro@mdca.org', senha: SENHA_DO_MOCK })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createRouter({
      routeTree: arvore,
      history: createMemoryHistory({ initialEntries: ['/financeiro/visao-geral'] }),
      context: { queryClient },
    })
    await router.load()
    expect(router.state.location.pathname).toBe('/financeiro/visao-geral')
    expect(queryClient.getQueryData(usuarioQueryOptions().queryKey)?.email).toBe('financeiro@mdca.org')
    desligar = aoEncerrarSessao((motivo) => void tratarFimDaSessao(motivo, router, queryClient))

    // A outra aba entra como alguém só da Gestão. O localStorage é o mesmo; o evento `storage`
    // chega só a esta aba.
    const antes = localStorage.getItem(CHAVE)
    await entrar({ email: 'projetos@mdca.org', senha: SENHA_DO_MOCK })
    window.dispatchEvent(
      new StorageEvent('storage', { key: CHAVE, oldValue: antes, newValue: localStorage.getItem(CHAVE), storageArea: localStorage }),
    )

    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/gestao/visao-geral'))
    expect(queryClient.getQueryData(usuarioQueryOptions().queryKey)?.email).toBe('projetos@mdca.org')
  })
})
