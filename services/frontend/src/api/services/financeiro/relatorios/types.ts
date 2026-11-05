import type { StatusLancamento, TipoLancamento } from '../lancamentos/types.ts'

export type FormatoDeRelatorio = 'csv' | 'xlsx'

export type ColunaDeRelatorio =
  | 'data'
  | 'descricao'
  | 'tipo'
  | 'valor'
  | 'categoria'
  | 'projeto'
  | 'conta'
  | 'parceiro'
  | 'status'
  | 'anexos'
  | 'recorrencia'

/** O que a tela de Relatórios escolhe nos passos Critérios, Colunas e Formato. */
export type FiltrosDeRelatorio = {
  formato: FormatoDeRelatorio
  /** Datas ISO (aaaa-mm-dd), inclusivas. */
  de?: string
  ate?: string
  /** Listas vazias ou ausentes: sem restrição. */
  projetoIds?: number[]
  categoriaIds?: number[]
  tipos?: TipoLancamento[]
  status?: StatusLancamento[]
  /** Na ordem do arquivo. Ausente: as colunas padrão do servidor. */
  colunas?: ColunaDeRelatorio[]
  incluirTotais?: boolean
}

export type RelatorioBaixado = { blob: Blob; nome: string }
