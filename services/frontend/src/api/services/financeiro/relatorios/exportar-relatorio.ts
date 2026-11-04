import { api } from '../../../client/index.ts'
import type { ReportColumnDto, ReportExportInputDto } from '../contrato.ts'
import type { ColunaDeRelatorio, FiltrosDeRelatorio, RelatorioBaixado } from './types.ts'

const COLUNAS: Record<ColunaDeRelatorio, ReportColumnDto> = {
  data: 'date',
  descricao: 'description',
  tipo: 'type',
  valor: 'amount',
  categoria: 'category',
  projeto: 'project',
  conta: 'account',
  parceiro: 'partner',
  status: 'status',
  anexos: 'attachments',
  recorrencia: 'recurrence',
}

/** Os filtros da tela no formato do contrato. */
export function paraReportExportInput(filtros: FiltrosDeRelatorio): ReportExportInputDto {
  return {
    format: filtros.formato,
    from: filtros.de,
    to: filtros.ate,
    projectIds: filtros.projetoIds,
    categoryIds: filtros.categoriaIds,
    types: filtros.tipos,
    statuses: filtros.status,
    columns: filtros.colunas?.map((coluna) => COLUNAS[coluna]),
    includeTotals: filtros.incluirTotais,
  }
}

/**
 * POST /transactions/export — os lançamentos que atendem aos filtros, nas colunas
 * escolhidas, como CSV ou XLSX. O servidor sugere o nome (`relatorio-Y-m-d-H-i-s.ext`).
 */
export async function exportarRelatorio(filtros: FiltrosDeRelatorio): Promise<RelatorioBaixado> {
  const { blob, nome } = await api.baixar('/financeiro/transactions/export', {
    metodo: 'POST',
    corpo: paraReportExportInput(filtros),
  })

  return { blob, nome: nome ?? `relatorio.${filtros.formato}` }
}
