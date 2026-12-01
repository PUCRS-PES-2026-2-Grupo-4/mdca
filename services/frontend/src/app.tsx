import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { useEffect } from 'react'
import { queryClient } from './api/client/query-client.ts'
import { aoEncerrarSessao } from './api/client/sessao.ts'
import ToastProvider from './components/feedback/toast/index.tsx'
import { ehTelaPublica } from './pages/exigir-sessao.ts'
import { router } from './router.tsx'

function App() {
  // A sessão caiu sem o usuário sair nesta aba (refresh token recusado, 401 mesmo com o token
  // renovado, ou fim da sessão em outra aba): volta ao login.
  useEffect(
    () =>
      aoEncerrarSessao((motivo) => {
        const { pathname, href } = router.state.location
        if (ehTelaPublica(pathname)) return

        // Expirou: avisa e guarda onde o usuário estava. Saiu em outra aba: como o botão de sair,
        // login sem aviso e sem voltar para cá.
        const search = motivo === 'expirada' ? { redirect: href, sessao: 'expirada' as const } : {}
        void router.navigate({ to: '/login', search }).then(() => queryClient.clear())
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
