import { createRoute, redirect } from '@tanstack/react-router'
import { rootRoute } from '../../root-route.tsx'
import { protegidaPor } from '../../sessao-encerrada.ts'
import ErroDeSessao from '../erro-de-sessao.tsx'
import { exigirPapel, exigirSessao } from '../exigir-sessao.ts'
import GestaoEducandos from './educandos/index.tsx'
import GestaoEquipe from './equipe/index.tsx'
import GestaoProjetos from './projetos/index.tsx'
import GestaoFinanciadores from './financiadores/index.tsx'
import GestaoVisaoGeral from './visao-geral/index.tsx'
import { GestaoLayout } from './layout.tsx'
import GestaoAtividades from './atividades/index.tsx'
import GestaoAuditoria from './auditoria/index.tsx'
import GestaoUsuarios from './usuarios/index.tsx'
import ConfiguracoesEmail from './configuracoes-email/index.tsx'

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

const financiadoresRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'financiadores',
  component: GestaoFinanciadores,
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

// Só administrador: cadastro, senha e status das contas do auth-service.
const usuariosRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'usuarios',
  beforeLoad: exigirPapel('admin'),
  component: GestaoUsuarios,
})

// Só admin: o layout já exigiu sessão e o módulo; aqui, o papel.
const configuracoesEmailRoute = createRoute({
  getParentRoute: () => gestaoLayoutRoute,
  path: 'configuracoes/email',
  beforeLoad: exigirPapel('admin'),
  component: ConfiguracoesEmail,
})

export const gestaoRoute = gestaoLayoutRoute.addChildren([
  indexRoute,
  visaoGeralRoute,
  projetosRoute,
  financiadoresRoute,
  educandosRoute,
  equipeRoute,
  atividadesRoute,
  auditoriaRoute,
  usuariosRoute,
  configuracoesEmailRoute,
])