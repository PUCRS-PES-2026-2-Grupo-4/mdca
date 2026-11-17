import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import { paraDataIso, paraNumero } from '../adaptadores.ts'
import type { PendingSearchResponseDto } from '../contrato.ts'
import { paraLancamentoResumido } from '../lancamentos/adaptar-lancamento.ts'
import type { BuscaDePendencias, FiltrosDePendencias } from './types.ts'

const CHAVE_DAS_ATRASADAS = 'atrasadas'

export function paraBuscaDePendencias(dto: PendingSearchResponseDto): BuscaDePendencias {
  return {
    hoje: paraDataIso(dto.today),
    total: dto.total,
    grupos: dto.groups.map((grupo) => ({
      chave: grupo.key === CHAVE_DAS_ATRASADAS ? grupo.key : paraDataIso(grupo.key),
      atrasadas: grupo.key === CHAVE_DAS_ATRASADAS,
      itens: grupo.items.map(paraLancamentoResumido),
    })),
    metricas: {
      saldoAtual: paraNumero(dto.metrics.currentBalance),
      aReceber: paraNumero(dto.metrics.receivable),
      aPagar: paraNumero(dto.metrics.payable),
      saldoProjetado30d: paraNumero(dto.metrics.projectedBalance30d),
    },
    projecao: dto.projection.map((ponto) => ({ marco: ponto.milestone, saldo: paraNumero(ponto.balance) })),
  }
}

/**
 * GET /transactions/pending/search — as pendências agrupadas por vencimento, os cards
 * e a projeção do saldo, tudo calculado pelo backend sobre os mesmos filtros.
 */
export async function buscarPendencias(filtros: FiltrosDePendencias, signal?: AbortSignal): Promise<BuscaDePendencias> {
  const resposta = await api.get<PendingSearchResponseDto>('/financeiro/transactions/pending/search', {
    query: { period: filtros.periodo, projectId: filtros.projetoIds },
    signal,
  })

  return paraBuscaDePendencias(resposta)
}

export function pendenciasQueryOptions(filtros: FiltrosDePendencias) {
  return queryOptions({
    queryKey: ['financeiro', 'pendencias', filtros] as const,
    queryFn: ({ signal }) => buscarPendencias(filtros, signal),
    // Ao trocar um filtro, o resultado anterior fica na tela até o novo chegar.
    placeholderData: keepPreviousData,
  })
}
