import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect } from 'react'
import { queryClient } from './api/client/query-client.ts'
import { aoEncerrarSessao } from './api/client/sessao.ts'
import ToastProvider from './components/feedback/toast/index.tsx'
import { router } from './router.tsx'
import { levarAoLogin } from './sessao-encerrada.ts'

function App() {
  // A sessão caiu sem o usuário sair nesta aba: volta ao login, se a tela pedir sessão.
  useEffect(() => aoEncerrarSessao((motivo) => void levarAoLogin(motivo, router, queryClient)), [])

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  )
}

export default App
