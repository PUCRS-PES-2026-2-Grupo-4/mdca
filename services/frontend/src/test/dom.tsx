import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach } from 'vitest'
import ToastProvider from '../components/feedback/toast/index.tsx'

/**
 * Base dos testes de componente (`// @vitest-environment jsdom` no topo do arquivo).
 * O jsdom não implementa `showModal`/`close` do `<dialog>`: aqui eles só abrem e fecham,
 * e `close` dispara o evento `close`, como o navegador faz (inclusive no Esc).
 */
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.setAttribute('open', '')
}
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  if (!this.open) return
  this.removeAttribute('open')
  this.dispatchEvent(new Event('close'))
}

// Sem `globals` no Vitest, o Testing Library não desmonta sozinho entre os testes.
afterEach(cleanup)

/**
 * Espera da 1ª carga de uma tela (`findBy*(…, {}, CARREGAMENTO)`). No 1º teste de cada arquivo
 * o worker está frio e, com a suíte em paralelo, render + fetch passam de 1 s, o padrão.
 * Espere por texto ou rótulo e só depois consulte o papel: cada `*ByRole` na tela inteira
 * custa centenas de ms no jsdom, e o `findByRole` o repete a cada mudança do DOM.
 */
export const CARREGAMENTO = { timeout: 5000 }

/** Renderiza com o TanStack Query (sem novas tentativas) e os toasts, como no `main.tsx`. */
export function renderizar(elemento: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{elemento}</ToastProvider>
    </QueryClientProvider>,
  )
}
