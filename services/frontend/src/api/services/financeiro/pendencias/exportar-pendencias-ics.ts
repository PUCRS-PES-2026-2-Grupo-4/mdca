import { api } from '../../../client/index.ts'
import type { FiltrosDePendencias } from './types.ts'

const NOME_PADRAO = 'pendencias.ics'

export type CalendarioDePendencias = { blob: Blob; nome: string }

/**
 * POST /transactions/pending/export.ics — as pendências como calendário (`text/calendar`).
 * Recebe os mesmos filtros da busca, na query e sem corpo, para exportar exatamente o que a tela mostra.
 */
export async function exportarPendenciasIcs(filtros: FiltrosDePendencias): Promise<CalendarioDePendencias> {
  const { blob, nome } = await api.baixar('/financeiro/transactions/pending/export.ics', {
    metodo: 'POST',
    query: { period: filtros.periodo, projectId: filtros.projetoIds },
  })

  return { blob, nome: nome ?? NOME_PADRAO }
}
