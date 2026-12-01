import type { LinhaTransacao, TipoDeTransacao } from '../semente.ts'
import { somarDias } from './datas.ts'
import { saldoPago, saldoProjetado, somar, somarComSinal } from './saldos.ts'

export type PeriodoDePendencias = 'atrasadas' | 'hoje' | '7d' | '30d' | 'todas'

export const PERIODOS: PeriodoDePendencias[] = ['atrasadas', 'hoje', '7d', '30d', 'todas']

/** Filtros que valem para tudo: lista, cards e gráfico. */
export type EscopoDePendencias = {
  projectIds: number[]
  types: TipoDeTransacao[]
  categoryIds: number[]
}

export type GrupoDePendencias = { key: string; items: LinhaTransacao[] }

export type Pendencias = {
  total: number
  groups: GrupoDePendencias[]
  currentBalanceCents: number
  receivableCents: number
  payableCents: number
  projectedBalance30dCents: number
  projection: { milestone: string; balanceCents: number }[]
}

const MARCOS_DA_PROJECAO = [7, 14, 30]

function noEscopo(linha: LinhaTransacao, { projectIds, types, categoryIds }: EscopoDePendencias): boolean {
  return (
    (projectIds.length === 0 || projectIds.includes(linha.projectId)) &&
    (types.length === 0 || types.includes(linha.type)) &&
    (categoryIds.length === 0 || categoryIds.includes(linha.categoryId))
  )
}

/**
 * `7d` e `30d` incluem o que já venceu (vencimento até hoje + N): quem abre a tela
 * precisa ver primeiro o que está atrasado. Os outros períodos são literais.
 */
function noPeriodo(linha: LinhaTransacao, periodo: PeriodoDePendencias, hoje: string): boolean {
  if (periodo === 'atrasadas') return linha.date < hoje
  if (periodo === 'hoje') return linha.date === hoje
  if (periodo === '7d') return linha.date <= somarDias(hoje, 7)
  if (periodo === '30d') return linha.date <= somarDias(hoje, 30)

  return true
}

function agrupar(pendentes: LinhaTransacao[], hoje: string): GrupoDePendencias[] {
  const grupos = new Map<string, LinhaTransacao[]>()
  const emOrdem = [...pendentes].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  for (const linha of emOrdem) {
    const chave = linha.date < hoje ? 'atrasadas' : linha.date
    grupos.set(chave, [...(grupos.get(chave) ?? []), linha])
  }

  // Em ordem de data, as atrasadas já saem primeiro.
  return [...grupos.entries()].map(([key, items]) => ({ key, items }))
}

/**
 * Pendências (contrato 1.3). O escopo (projeto, tipo, categoria) vale para tudo; o
 * período só recorta a lista, o total, "a receber" e "a pagar". O saldo atual, o
 * projetado e o gráfico são retratos de hoje e não mudam com o período.
 */
export function calcularPendencias(
  transacoes: LinhaTransacao[],
  escopo: EscopoDePendencias,
  periodo: PeriodoDePendencias,
  hoje: string,
): Pendencias {
  const doEscopo = transacoes.filter((linha) => noEscopo(linha, escopo))
  const pendentes = doEscopo.filter((linha) => linha.status === 'pendente')
  const filtradas = pendentes.filter((linha) => noPeriodo(linha, periodo, hoje))

  const saldoAtual = saldoPago(doEscopo)
  const saldoComAtrasadas = saldoAtual + somarComSinal(pendentes.filter((linha) => linha.date < hoje))

  return {
    total: filtradas.length,
    groups: agrupar(filtradas, hoje),
    currentBalanceCents: saldoAtual,
    receivableCents: somar(filtradas.filter((linha) => linha.type === 'entrada')),
    payableCents: somar(filtradas.filter((linha) => linha.type !== 'entrada')),
    projectedBalance30dCents: saldoProjetado(doEscopo, hoje, 30),
    projection: [
      // Marcos acumulados: cada um soma os pendentes que vencem até ele, atrasados
      // inclusive, para a dívida vencida não sumir dos pontos seguintes.
      { milestone: 'atrasadas', balanceCents: saldoComAtrasadas },
      {
        milestone: 'hoje',
        balanceCents: saldoComAtrasadas + somarComSinal(pendentes.filter((linha) => linha.date === hoje)),
      },
      ...MARCOS_DA_PROJECAO.map((dias) => ({
        milestone: `+${dias}d`,
        balanceCents: saldoProjetado(doEscopo, hoje, dias),
      })),
    ],
  }
}
