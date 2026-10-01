import { setupWorker } from 'msw/browser'
import { reiniciarDb } from './db.ts'
import { armarFalha, lerFalha, limparFalhas, type Falha } from './falhas.ts'
import { handlers } from './handlers/index.ts'
import { definirHoje, reiniciarRelogio } from './relogio.ts'

type ControleDoMock = {
  /** Arma um erro forçado: `__mdcaMock.falhar({ metodo: 'GET', caminho: '/transactions/search', status: 500 })`. */
  falhar: (falha: Falha) => void
  limpar: () => void
  /** Muda a data de hoje do mock (`aaaa-mm-dd`), para ver as telas em outro dia. */
  definirHoje: (data: string) => void
  /** Volta o banco em memória para a semente e o relógio para a data padrão. */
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
    },
  }

  await setupWorker(...handlers).start({
    onUnhandledFrame: 'bypass',
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  })
}
