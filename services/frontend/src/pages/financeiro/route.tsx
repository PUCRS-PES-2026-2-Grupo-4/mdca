import { createRoute, redirect } from '@tanstack/react-router'
import { rootRoute } from '../../root-route.tsx'
import FinanceiroAuditoria from './auditoria/index.tsx'
import FinanceiroLancamentos from './lancamentos/index.tsx'
import FinanceiroOrcamento from './orcamento/index.tsx'
import FinanceiroParceiros from './parceiros/index.tsx'
import FinanceiroPendencias from './pendencias/index.tsx'
import FinanceiroRelatorios from './relatorios/index.tsx'
import FinanceiroVisaoGeral from './visao-geral/index.tsx'
import { FinanceiroLayout } from './layout.tsx'

const financeiroLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'financeiro',
  component: FinanceiroLayout
})

const indexRoute = createRoute({
  getParentRoute: () => financeiroLayoutRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/financeiro/visao-geral' })
  },
})

const visaoGeralRoute = createRoute({
  getParentRoute: () => financeiroLayoutRoute,
  path: 'visao-geral',
  component: FinanceiroVisaoGeral,
})

const lancamentosRoute = createRoute({
  getParentRoute: () => financeiroLayoutRoute,
  path: 'lancamentos',
  component: FinanceiroLancamentos,
})

const pendenciasRoute = createRoute({
  getParentRoute: () => financeiroLayoutRoute,
  path: 'pendencias',
  component: FinanceiroPendencias,
})

const orcamentoRoute = createRoute({
  getParentRoute: () => financeiroLayoutRoute,
  path: 'orcamento',
  component: FinanceiroOrcamento,
})

const parceirosRoute = createRoute({
  getParentRoute: () => financeiroLayoutRoute,
  path: 'parceiros',
  component: FinanceiroParceiros,
})

const relatoriosRoute = createRoute({
  getParentRoute: () => financeiroLayoutRoute,
  path: 'relatorios',
  component: FinanceiroRelatorios,
})

const auditoriaRoute = createRoute({
  getParentRoute: () => financeiroLayoutRoute,
  path: 'auditoria',
  component: FinanceiroAuditoria,
})

const financeiroRoute = financeiroLayoutRoute.addChildren([
  indexRoute,
  visaoGeralRoute,
  lancamentosRoute,
  pendenciasRoute,
  orcamentoRoute,
  parceirosRoute,
  relatoriosRoute,
  auditoriaRoute,
])

export { financeiroRoute }
