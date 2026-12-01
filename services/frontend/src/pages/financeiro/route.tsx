import { createRoute, redirect } from '@tanstack/react-router'
import type { StatusLancamento } from '../../api/services/financeiro/lancamentos/types.ts'
import { rootRoute } from '../../root-route.tsx'
import { protegidaPor } from '../../sessao-encerrada.ts'
import ErroDeSessao from '../erro-de-sessao.tsx'
import { exigirSessao } from '../exigir-sessao.ts'
import FinanceiroAuditoria from './auditoria/index.tsx'
import FinanceiroContas from './contas/index.tsx'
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
  ...protegidaPor(exigirSessao('financeiro')),
  errorComponent: ErroDeSessao,
  component: FinanceiroLayout,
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

export type LancamentosSearch = {
  /** Mês em ISO (aaaa-mm). */
  mes?: string
  categoriaId?: number
  projetoId?: number
  status?: StatusLancamento
}

const STATUS_VALIDOS: StatusLancamento[] = ['pago', 'pendente', 'cancelado']

function texto(valor: unknown): string | undefined {
  return typeof valor === 'string' && valor.trim() ? valor : undefined
}

/** Id de uma referência: chega como número ou como texto, conforme quem montou a URL. */
function id(valor: unknown): number | undefined {
  const numero = typeof valor === 'number' ? valor : Number(texto(valor))

  return Number.isInteger(numero) && numero > 0 ? numero : undefined
}

const lancamentosRoute = createRoute({
  getParentRoute: () => financeiroLayoutRoute,
  path: 'lancamentos',
  component: FinanceiroLancamentos,
  // Outras telas (ex.: Visão Geral) abrem os lançamentos já filtrados. O que for inválido é descartado.
  validateSearch: (search: Record<string, unknown>): LancamentosSearch => {
    const mes = texto(search.mes)
    const status = texto(search.status) as StatusLancamento | undefined

    return {
      mes: mes && /^\d{4}-\d{2}$/.test(mes) ? mes : undefined,
      categoriaId: id(search.categoriaId),
      projetoId: id(search.projetoId),
      status: status && STATUS_VALIDOS.includes(status) ? status : undefined,
    }
  },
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

const contasRoute = createRoute({
  getParentRoute: () => financeiroLayoutRoute,
  path: 'contas',
  component: FinanceiroContas,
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
  contasRoute,
  relatoriosRoute,
  auditoriaRoute,
])

export { financeiroRoute }
