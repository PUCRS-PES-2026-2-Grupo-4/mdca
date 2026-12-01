import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import { paraNumero } from '../adaptadores.ts'
import type { ProjectResultDto, VisaoGeralResponseDto } from '../contrato.ts'
import { paraLancamentoResumido } from '../lancamentos/adaptar-lancamento.ts'
import type { LancamentoResumido } from '../lancamentos/types.ts'

export type ResultadoDoMes = {
  entradas: number
  saidas: number
  saldo: number
  /** Entradas pendentes do mês. */
  aReceber: number
  /** Saídas e planejados pendentes do mês. */
  aPagar: number
  /** Saldo pago + pendentes e recorrências previstos para os próximos 30 dias. */
  saldoProjetado30d: number
}

export type FatiaPorCategoria = { categoriaId: number; categoria: string; valor: number; pct: number }

export type UsoDoOrcamento = { projetoId: number; projeto: string; total: number; gasto: number; pct: number }

export type ResultadoDoProjeto = {
  projetoId: number
  projeto: string
  receitas: number
  despesas: number
  saldo: number
  aReceber: number
  aPagar: number
}

export type ResumoFinanceiro = {
  mes: string
  resultado: ResultadoDoMes
  ultimos: LancamentoResumido[]
  recorrentesAtivos: number
  proximosVencimentos: LancamentoResumido[]
  orcamentos: UsoDoOrcamento[]
  gastosPorCategoria: FatiaPorCategoria[]
  receitasPorCategoria: FatiaPorCategoria[]
  porProjeto: ResultadoDoProjeto[]
  totalPorProjeto: Omit<ResultadoDoProjeto, 'projetoId' | 'projeto'>
}

function paraResultado(dto: Omit<ProjectResultDto, 'projectId' | 'projectName'>) {
  return {
    receitas: paraNumero(dto.income),
    despesas: paraNumero(dto.expenses),
    saldo: paraNumero(dto.balance),
    aReceber: paraNumero(dto.receivable),
    aPagar: paraNumero(dto.payable),
  }
}

function paraFatias(dto: VisaoGeralResponseDto['expensesByCategory']): FatiaPorCategoria[] {
  return dto.map((fatia) => ({
    categoriaId: fatia.categoryId,
    categoria: fatia.categoryName,
    valor: paraNumero(fatia.amount),
    pct: fatia.pct,
  }))
}

export function paraResumo(dto: VisaoGeralResponseDto): ResumoFinanceiro {
  return {
    mes: dto.month,
    resultado: {
      entradas: paraNumero(dto.result.income),
      saidas: paraNumero(dto.result.expenses),
      saldo: paraNumero(dto.result.balance),
      aReceber: paraNumero(dto.result.receivable),
      aPagar: paraNumero(dto.result.payable),
      saldoProjetado30d: paraNumero(dto.result.projectedBalance30d),
    },
    ultimos: dto.latestTransactions.map(paraLancamentoResumido),
    recorrentesAtivos: dto.activeRecurringCount,
    proximosVencimentos: dto.upcomingDue.map(paraLancamentoResumido),
    orcamentos: dto.budgetUsage.map((uso) => ({
      projetoId: uso.projectId,
      projeto: uso.projectName,
      total: paraNumero(uso.total),
      gasto: paraNumero(uso.spent),
      pct: uso.pct,
    })),
    gastosPorCategoria: paraFatias(dto.expensesByCategory),
    receitasPorCategoria: paraFatias(dto.incomeByCategory),
    porProjeto: dto.byProject.map((linha) => ({
      projetoId: linha.projectId,
      projeto: linha.projectName,
      ...paraResultado(linha),
    })),
    totalPorProjeto: paraResultado(dto.totalByProject),
  }
}

/** GET /pages/visao-geral?month=aaaa-mm — tudo o que a Visão geral mostra, já calculado pelo backend. */
export async function obterResumoFinanceiro(mes: string, signal?: AbortSignal): Promise<ResumoFinanceiro> {
  const resposta = await api.get<VisaoGeralResponseDto>('/financeiro/pages/visao-geral', {
    query: { month: mes },
    signal,
  })

  return paraResumo(resposta)
}

export function resumoFinanceiroQueryOptions(mes: string) {
  return queryOptions({
    queryKey: ['financeiro', 'visao-geral', mes] as const,
    queryFn: ({ signal }) => obterResumoFinanceiro(mes, signal),
  })
}
