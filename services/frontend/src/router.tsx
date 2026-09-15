import { createRoute, createRouter, redirect } from '@tanstack/react-router'
import { queryClient } from './api/client/query-client.ts'
import { financeiroRoute } from './pages/financeiro/route.tsx'
import { gestaoRoute } from './pages/gestao/route.tsx'
import { loginRoute } from './pages/login/route.tsx'
import { rootRoute } from './root-route.tsx'

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/login' })
  },
})

const routeTree = rootRoute.addChildren([indexRoute, loginRoute, financeiroRoute, gestaoRoute])

export const router = createRouter({
  routeTree,
  context: { queryClient },
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
