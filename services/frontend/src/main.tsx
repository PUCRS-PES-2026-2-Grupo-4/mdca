import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/index.css'
import App from './app.tsx'
import { aplicarTemaSalvo } from './lib/use-theme.ts'

aplicarTemaSalvo()

async function iniciar() {
  // Mock server (src/mocks): só entra no bundle e só liga com VITE_API_MOCK=1.
  if (import.meta.env.VITE_API_MOCK === '1') {
    try {
      const { iniciarMock } = await import('./mocks/browser.ts')
      await iniciarMock()
    } catch (erro) {
      console.error('Não foi possível ligar o mock server.', erro)
    }
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void iniciar()
