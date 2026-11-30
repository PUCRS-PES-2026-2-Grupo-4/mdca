import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect } from 'react'
import { queryClient } from './api/client/query-client.ts'
import { aoEncerrarSessao } from './api/client/sessao.ts'
import ToastProvider from './components/feedback/toast/index.tsx'
import { router } from './router.tsx'
import { tratarFimDaSessao } from './sessao-encerrada.ts'

function App() {
  // A sessão desta aba acabou sem o usuário sair nela: login, ou os dados do usuário novo.
  useEffect(() => aoEncerrarSessao((motivo) => void tratarFimDaSessao(motivo, router, queryClient)), [])

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  )
}

export default App
