import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { queryClient } from './api/client/query-client.ts'
import ToastProvider from './components/feedback/toast/index.tsx'
import { OuvinteDaSessao } from './ouvinte-da-sessao.tsx'
import { router } from './router.tsx'

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        {/* A sessão desta aba acabou sem o usuário sair nela: login, ou os dados do usuário novo. */}
        <OuvinteDaSessao router={router} queryClient={queryClient} />
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  )
}

export default App
