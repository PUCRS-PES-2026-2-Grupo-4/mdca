export type TipoLancamento = 'entrada' | 'saida' | 'planejado'
export type StatusLancamento = 'pago' | 'pendente' | 'cancelado'
export type Frequencia = 'mensal' | 'quinzenal' | 'semanal'

export type FimRecorrencia = {
  modo: 'nunca' | 'ocorrencias' | 'data'
  valor?: string
}

/** O que as listas mostram de um lançamento (`TransactionSummary` no contrato). */
export type LancamentoResumido = {
  id: number
  descricao: string
  tipo: TipoLancamento
  status: StatusLancamento
  /** Valor absoluto; o sinal vem do tipo. */
  valor: number
  /** Data em ISO (aaaa-mm-dd). */
  data: string
  /** De cada referência a API manda o id e o nome já resolvido. */
  categoriaId: number
  categoria: string
  projetoId: number
  projeto: string
  contaId: number
  conta: string
  recorrente: boolean
  /** Motivo do cancelamento. */
  motivo?: string
}

/** O lançamento completo, com os campos do formulário (`TransactionDetail` no contrato). */
export type Lancamento = LancamentoResumido & {
  parceiroId?: number
  parceiro?: string
  observacoes?: string
  anexos: string[]
  frequencia?: Frequencia
  fimRecorrencia?: FimRecorrencia
}

/** O que o formulário devolve para criar ou editar: as referências vão por id. */
export type NovoLancamento = {
  descricao: string
  tipo: TipoLancamento
  status: StatusLancamento
  valor: number
  data: string
  categoriaId: number
  projetoId: number
  contaId: number
  parceiroId?: number
  anexos: string[]
  recorrente: boolean
  frequencia?: Frequencia
  fimRecorrencia?: FimRecorrencia
}

export type FiltrosLancamentos = {
  /** Mês em ISO (aaaa-mm). Sem ele, a listagem traz todos os meses. */
  mes?: string
  /** Texto livre, casado com a descrição. */
  busca?: string
  tipos?: TipoLancamento[]
  status?: StatusLancamento[]
  categoriaIds?: number[]
  projetoIds?: number[]
}

/** Totais dos cards, calculados pelo backend sobre os lançamentos que a busca devolveu. */
export type MetricasDeLancamentos = {
  /** Entradas pagas. */
  entradas: number
  /** Saídas pagas. */
  saidas: number
  /** Entradas pagas menos saídas pagas. */
  saldo: number
  /** Soma dos pendentes, de qualquer tipo. */
  pendentes: number
}

export type BuscaDeLancamentos = {
  lancamentos: Lancamento[]
  total: number
  metricas: MetricasDeLancamentos
}
