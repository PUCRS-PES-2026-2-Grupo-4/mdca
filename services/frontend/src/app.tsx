import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect } from 'react'
import { queryClient } from './api/client/query-client.ts'
import { aoEncerrarSessao } from './api/client/sessao.ts'
import ToastProvider from './components/feedback/toast/index.tsx'
import { ehTelaPublica } from './pages/exigir-sessao.ts'
import { router } from './router.tsx'

function App() {
  // A sessão caiu sozinha (refresh token recusado): volta ao login, guardando onde o usuário estava.
  useEffect(
    () =>
      aoEncerrarSessao(() => {
        const { pathname, href } = router.state.location
        if (ehTelaPublica(pathname)) return

        void router
          .navigate({ to: '/login', search: { redirect: href, sessao: 'expirada' } })
          .then(() => queryClient.clear())
      }),
    [],
  )

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  )
}

export default App
