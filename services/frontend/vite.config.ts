import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const financeiro = env.FINANCEIRO_API_URL || 'http://localhost:8080'
  const gestao = env.GESTAO_API_URL || 'http://localhost:8081'
  // Mock server (src/mocks): `npm run dev:mock`, ou VITE_API_MOCK=1 no ambiente.
  const mock = mode === 'mock' || env.VITE_API_MOCK === '1'

  return {
    plugins: [react(), tailwindcss()],
    define: {
      'import.meta.env.VITE_API_MOCK': JSON.stringify(mock ? '1' : ''),
    },
    server: {
      // The browser only talks to Vite, which forwards to the services and avoids CORS in dev.
      proxy: {
        // /api/financeiro/transactions → financial-service /api/v1/transactions
        '/api/financeiro': {
          target: financeiro,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/financeiro/, '/api/v1'),
        },
        // /api/gestao/projetos → management-service /projetos
        '/api/gestao': {
          target: gestao,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/gestao/, ''),
        },
      },
    },
    test: {
      environment: 'node',
      setupFiles: ['./src/test/setup.ts'],
      // Em Node o fetch precisa de URL absoluta; o mock casa qualquer origem.
      env: { VITE_API_URL: 'http://localhost/api' },
    },
  }
})
