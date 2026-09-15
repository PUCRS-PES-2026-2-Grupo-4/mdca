import { createRoute } from '@tanstack/react-router'
import { rootRoute } from '../../root-route.tsx'
import Login from './index.tsx'

export const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'login',
  component: Login,
})
