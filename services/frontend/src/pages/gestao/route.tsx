import { createRoute, redirect } from '@tanstack/react-router'
import { rootRoute } from '../../root-route.tsx'
import { protegidaPor } from '../../sessao-encerrada.ts'
import ErroDeSessao from '../erro-de-sessao.tsx'
import { exigirSessao } from '../exigir-sessao.ts'
import GestaoEducandos from './educandos/index.tsx'
import GestaoEquipe from './equipe/index.tsx'
import GestaoProjetos from './projetos/index.tsx'
import GestaoVisaoGeral from './visao-geral/index.tsx'
import { GestaoLayout } from './layout.tsx'
import GestaoAtividades from './atividades/index.tsx'
import GestaoAuditoria from './auditoria/index.tsx'

const gestaoLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'gestao',
  ...protegidaPor(exigirSessao('gestao')),
  errorComponent: ErroDeSessao,
  component: GestaoLayout,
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

const educandosRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'educandos',
  component: GestaoEducandos,
})

const equipeRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'equipe',
  component: GestaoEquipe,
})

const atividadesRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'atividades',
  component: GestaoAtividades,
})

const auditoriaRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'auditoria',
  component: GestaoAuditoria,
})

export const gestaoRoute = gestaoLayoutRoute.addChildren([
  indexRoute,
  visaoGeralRoute,
  projetosRoute,
  educandosRoute,
  equipeRoute,
  atividadesRoute,
  auditoriaRoute,
])