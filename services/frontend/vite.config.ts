import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const financeiro = env.FINANCEIRO_API_URL ?? 'http://localhost:8080'
  const gestao = env.GESTAO_API_URL ?? 'http://localhost:8081'

  return {
    plugins: [react(), tailwindcss()],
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
  }
})
