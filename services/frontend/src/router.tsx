import { createRoute, createRouter, redirect } from '@tanstack/react-router'
import { queryClient } from './api/client/query-client.ts'
import { componentesRoute } from './pages/componentes/route.tsx'
import { financeiroRoute } from './pages/financeiro/route.tsx'
import { gestaoRoute } from './pages/gestao/route.tsx'
import { loginRoute } from './pages/login/route.tsx'
import { recuperarSenhaRoute } from './pages/recuperar-senha/route.tsx'
import { rootRoute } from './root-route.tsx'

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/login' })
  },
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  recuperarSenhaRoute,
  financeiroRoute,
  gestaoRoute,
  componentesRoute,
])

export const router = createRouter({
  routeTree,
  context: { queryClient },
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }

  interface StaticDataRouteOption {
    /**
     * A rota (e tudo abaixo dela) só abre com sessão. Quem põe é `protegidaPor`, junto com a
     * guarda. Se a sessão cair numa tela assim, o app leva ao login (`tratarFimDaSessao`).
     */
    exigeSessao?: boolean
  }
}
