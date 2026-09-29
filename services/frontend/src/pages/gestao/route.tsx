import { createRoute, redirect } from '@tanstack/react-router'
import { rootRoute } from '../../root-route.tsx'
import GestaoBeneficiarios from './beneficiarios/index.tsx'
import GestaoEquipe from './equipe/index.tsx'
import GestaoProjetos from './projetos/index.tsx'
import GestaoVisaoGeral from './visao-geral/index.tsx'
import { GestaoLayout } from './layout.tsx'

const gestaoLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'gestao',
  component: GestaoLayout 
})

const indexRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/gestao/visao-geral' })
  },
})

const visaoGeralRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'visao-geral',
  component: GestaoVisaoGeral,
})

const projetosRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'projetos',
  component: GestaoProjetos,
})

const beneficiariosRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'beneficiarios',
  component: GestaoBeneficiarios,
})

const equipeRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'equipe',
  component: GestaoEquipe,
})

export const gestaoRoute = gestaoLayoutRoute.addChildren([
  indexRoute,
  visaoGeralRoute,
  projetosRoute,
  beneficiariosRoute,
  equipeRoute,
])
