import { setupWorker } from 'msw/browser'
import { reiniciarDb } from './db.ts'
import { armarFalha, lerFalha, limparFalhas, type Falha } from './falhas.ts'
import { montarHandlers } from './handlers/index.ts'
import { reiniciarRecuperacao } from './recuperacao-de-senha.ts'
import { definirHoje, reiniciarRelogio } from './relogio.ts'
import { reiniciarSessoes } from './usuarios.ts'

type ControleDoMock = {
  /** Arma um erro forçado: `__mdcaMock.falhar({ metodo: 'GET', caminho: '/transactions/search', status: 500 })`. */
  falhar: (falha: Falha) => void
  limpar: () => void
  /** Muda a data de hoje do mock (`aaaa-mm-dd`), para ver as telas em outro dia. */
  definirHoje: (data: string) => void
  /** Volta o banco em memória para a semente, o relógio para a data padrão e esquece sessões e recuperações de senha. */
  reiniciar: () => void
}

declare global {
  interface Window {
    __mdcaMock?: ControleDoMock
  }
}

/** `?__falha=GET%20/today%20500` arma a falha antes da primeira requisição da tela. */
function armarFalhasDaUrl(): void {
  for (const texto of new URLSearchParams(window.location.search).getAll('__falha')) {
    const falha = lerFalha(texto)
    if (falha) armarFalha(falha)
  }
}

/** Liga o mock server no navegador. Chamado só pelo `main.tsx`, com `VITE_API_MOCK=1`. */
export async function iniciarMock(): Promise<void> {
  armarFalhasDaUrl()
  window.__mdcaMock = {
    falhar: armarFalha,
    limpar: limparFalhas,
    definirHoje,
    reiniciar: () => {
      reiniciarDb()
      reiniciarRelogio()
      reiniciarSessoes()
      reiniciarRecuperacao()
    },
  }

  // No navegador o financeiro exige token, para a tela de login valer de verdade.
  const handlers = montarHandlers({ authReal: import.meta.env.VITE_AUTH_REAL === '1', exigirToken: true })

  await setupWorker(...handlers).start({
    onUnhandledFrame: 'bypass',
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  })
}
