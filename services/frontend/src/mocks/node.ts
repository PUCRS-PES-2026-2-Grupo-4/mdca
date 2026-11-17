import { setupServer } from 'msw/node'
import { handlers } from './handlers/index.ts'

/** O mesmo mock server, para os testes (Vitest roda em Node, sem service worker). */
export const servidor = setupServer(...handlers)
