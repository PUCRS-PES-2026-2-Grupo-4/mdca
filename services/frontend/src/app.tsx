import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect } from 'react'
import { queryClient } from './api/client/query-client.ts'
import { aoEncerrarSessao } from './api/client/sessao.ts'
import ToastProvider from './components/feedback/toast/index.tsx'
import { router } from './router.tsx'

/** Telas que não dependem de sessão: a sessão velha cair enquanto se está nelas não muda nada. */
const TELAS_PUBLICAS = ['/login', '/recuperar-senha']

function App() {
  // A sessão caiu sozinha (refresh token recusado): volta ao login, guardando onde o usuário estava.
  useEffect(
    () =>
      aoEncerrarSessao(() => {
        const { pathname, href } = router.state.location
        if (TELAS_PUBLICAS.includes(pathname)) return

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
