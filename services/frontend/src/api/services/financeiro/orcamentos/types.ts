export type PeriodoDeOrcamento = 'Mensal' | 'Semestral' | 'Anual'

/** Orçamento de um projeto com o uso dele, calculado pelo backend a partir dos lançamentos. */
export type Orcamento = {
  id: number
  projetoId: number
  projeto: string
  valorTotal: number
  periodo: PeriodoDeOrcamento
  /** Despesas pagas na janela do orçamento. */
  realizado: number
  /** Despesas ainda pendentes na janela. */
  planejado: number
  /** Quanto falta para o limite: fica negativo quando o realizado passa do total. */
  disponivel: number
  receitas: number
  despesas: number
  saldo: number
  acimaDoLimite: boolean
}

export type NovoOrcamento = {
  projetoId: number
  valorTotal: number
  periodo: PeriodoDeOrcamento
}

export type FiltrosDeOrcamentos = {
  /** Mês de referência (aaaa-mm) do realizado e do planejado; sem ele, o mês corrente do backend. */
  mes?: string
}

export type BuscaDeOrcamentos = {
  /** Mês de referência (aaaa-mm) que o backend usou. */
  mes: string
  orcamentos: Orcamento[]
}
