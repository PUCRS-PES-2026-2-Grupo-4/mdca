import { delay, http, HttpResponse } from 'msw'
import type { PendingSearchResponseDto } from '../../api/services/financeiro/contrato.ts'
import { gerarCalendario } from '../calculos/ics.ts'
import { calcularPendencias, PERIODOS, type EscopoDePendencias, type PeriodoDePendencias } from '../calculos/pendencias.ts'
import { db } from '../db.ts'
import { hoje } from '../relogio.ts'
import type { TipoDeTransacao } from '../semente.ts'
import { dinheiro, paraTransactionSummary } from '../serializar.ts'
import { ids, listaDe, ParametroInvalido } from './parametros.ts'
import { erro, rota } from './rota.ts'

const TIPOS: TipoDeTransacao[] = ['entrada', 'saida', 'planejado']
const PERIODO_PADRAO: PeriodoDePendencias = '30d'

/** Filtros de `GET /transactions/pending/search`, os mesmos do export `.ics`. */
export function lerFiltrosDePendencias(parametros: URLSearchParams): {
  periodo: PeriodoDePendencias
  escopo: EscopoDePendencias
} {
  const [periodo = PERIODO_PADRAO, ...demais] = listaDe(parametros, 'period', PERIODOS)
  if (demais.length > 0) throw new ParametroInvalido('period aceita um valor só.')

  return {
    periodo,
    escopo: {
      projectIds: ids(parametros, 'projectId'),
      types: listaDe(parametros, 'type', TIPOS),
      categoryIds: ids(parametros, 'categoryId'),
    },
  }
}

export const pendencias = [
  // Contrato 1.3: a lista agrupada por vencimento, os cards e o gráfico de projeção.
  http.get(rota('/transactions/pending/search'), async ({ request }) => {
    await delay()

    let filtros: ReturnType<typeof lerFiltrosDePendencias>
    try {
      filtros = lerFiltrosDePendencias(new URL(request.url).searchParams)
    } catch (falha) {
      if (falha instanceof ParametroInvalido) return erro(400, falha.message)
      throw falha
    }

    const resultado = calcularPendencias(db.transacoes.listar(), filtros.escopo, filtros.periodo, hoje())
    const resposta: PendingSearchResponseDto = {
      today: hoje(),
      total: resultado.total,
      groups: resultado.groups.map((grupo) => ({ key: grupo.key, items: grupo.items.map(paraTransactionSummary) })),
      metrics: {
        currentBalance: dinheiro(resultado.currentBalanceCents),
        receivable: dinheiro(resultado.receivableCents),
        payable: dinheiro(resultado.payableCents),
        projectedBalance30d: dinheiro(resultado.projectedBalance30dCents),
      },
      projection: resultado.projection.map((ponto) => ({
        milestone: ponto.milestone,
        balance: dinheiro(ponto.balanceCents),
      })),
    }

    return HttpResponse.json(resposta)
  }),

  // Contrato 2.4: o mesmo conjunto da busca, como calendário para baixar.
  http.get(rota('/transactions/pending/export.ics'), async ({ request }) => {
    await delay()

    let filtros: ReturnType<typeof lerFiltrosDePendencias>
    try {
      filtros = lerFiltrosDePendencias(new URL(request.url).searchParams)
    } catch (falha) {
      if (falha instanceof ParametroInvalido) return erro(400, falha.message)
      throw falha
    }

    const { groups } = calcularPendencias(db.transacoes.listar(), filtros.escopo, filtros.periodo, hoje())
    const pendentes = groups
      .flatMap((grupo) => grupo.items)
      .map((linha) => {
        const { projectName, categoryName } = paraTransactionSummary(linha)

        return { ...linha, projectName, categoryName }
      })

    return new HttpResponse(gerarCalendario(pendentes, hoje()), {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="pendencias-${hoje()}.ics"`,
      },
    })
  }),
]
