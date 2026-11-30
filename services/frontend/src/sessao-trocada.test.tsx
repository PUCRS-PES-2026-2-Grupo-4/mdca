// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRouteWithContext, createRoute, createRouter } from '@tanstack/react-router'
import { act, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { entrar } from './api/services/auth/entrar.ts'
import { usuarioQueryOptions } from './api/services/auth/obter-usuario.ts'
import ToastProvider from './components/feedback/toast/index.tsx'
import { Modal } from './components/modals/modal/index.tsx'
import { SENHA_DO_MOCK } from './mocks/usuarios.ts'
import { OuvinteDaSessao } from './ouvinte-da-sessao.tsx'
import { exigirSessao } from './pages/exigir-sessao.ts'
import type { RouterContext } from './root-route.tsx'
import { AVISO_DE_FORMULARIO_FECHADO, protegidaPor } from './sessao-encerrada.ts'
import './test/dom.tsx'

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

afterEach(() => {
  localStorage.clear()
})

/** Um modal aberto na tela, como os de criar/editar (com `<form>`) ou os de detalhe (sem). */
function ModalAberto({ formulario }: { formulario: boolean }) {
  const [aberto, setAberto] = useState(true)

  return (
    <Modal isOpen={aberto} onClose={() => setAberto(false)} title="Novo lançamento">
      {formulario ? (
        <form>
          <input aria-label="Descrição" />
        </form>
      ) : (
        <p>Detalhe</p>
      )}
    </Modal>
  )
}

/**
 * Aba logada como financeiro em /financeiro/visao-geral, com o app ouvindo o fim da sessão e, se
 * pedido, um modal aberto.
 */
async function abrirAba(modal?: 'formulario' | 'detalhe') {
  await entrar({ email: 'financeiro@mdca.org', senha: SENHA_DO_MOCK })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createRouter({
    routeTree: arvore,
    history: createMemoryHistory({ initialEntries: ['/financeiro/visao-geral'] }),
    context: { queryClient },
  })
  await router.load()
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <OuvinteDaSessao router={router} queryClient={queryClient} />
        {modal && <ModalAberto formulario={modal === 'formulario'} />}
      </ToastProvider>
    </QueryClientProvider>,
  )

  return { router, queryClient }
}

/**
 * A outra aba entra como alguém só da Gestão. O localStorage é o mesmo; o evento `storage` chega
 * só a esta aba.
 */
async function outraAbaEntraComoProjetos() {
  const antes = localStorage.getItem(CHAVE)
  await entrar({ email: 'projetos@mdca.org', senha: SENHA_DO_MOCK })
  act(() => {
    window.dispatchEvent(
      new StorageEvent('storage', { key: CHAVE, oldValue: antes, newValue: localStorage.getItem(CHAVE), storageArea: localStorage }),
    )
  })
}

function dialogAberto(): boolean {
  return document.querySelector('dialog')?.open ?? false
}

describe('sessão trocada em outra aba (de ponta a ponta)', () => {
  it('login de novo com outro usuário: a aba roda as guardas e vai aonde o usuário novo pode ir', async () => {
    const { router, queryClient } = await abrirAba()
    expect(router.state.location.pathname).toBe('/financeiro/visao-geral')
    expect(queryClient.getQueryData(usuarioQueryOptions().queryKey)?.email).toBe('financeiro@mdca.org')

    await outraAbaEntraComoProjetos()

    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/gestao/visao-geral'))
    expect(queryClient.getQueryData(usuarioQueryOptions().queryKey)?.email).toBe('projetos@mdca.org')
    expect(screen.queryByText(AVISO_DE_FORMULARIO_FECHADO)).toBeNull()
  })

  it('formulário aberto: fecha o modal e avisa', async () => {
    const { router } = await abrirAba('formulario')
    expect(dialogAberto()).toBe(true)

    await outraAbaEntraComoProjetos()

    expect(await screen.findByText(AVISO_DE_FORMULARIO_FECHADO)).toBeTruthy()
    expect(dialogAberto()).toBe(false)
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/gestao/visao-geral'))
  })

  it('modal sem formulário (detalhe): fecha sem avisar', async () => {
    await abrirAba('detalhe')
    expect(dialogAberto()).toBe(true)

    await outraAbaEntraComoProjetos()

    await vi.waitFor(() => expect(dialogAberto()).toBe(false))
    expect(screen.queryByText(AVISO_DE_FORMULARIO_FECHADO)).toBeNull()
  })
})
