import { createRoute } from '@tanstack/react-router'
import { rootRoute } from '../../root-route.tsx'
import Componentes from './index.tsx'

export const componentesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'componentes',
  component: Componentes,
})
