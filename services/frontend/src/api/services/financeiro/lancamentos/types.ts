export type TipoLancamento = 'entrada' | 'saida' | 'planejado'
export type StatusLancamento = 'pago' | 'pendente' | 'cancelado'
export type Frequencia = 'mensal' | 'quinzenal' | 'semanal'

export type FimRecorrencia = {
  modo: 'nunca' | 'ocorrencias' | 'data'
  valor?: string
}

/** Arquivo anexado a um lançamento (nota fiscal, comprovante, contrato). */
export type Anexo = {
  id: number
  nome: string
  /** Endereço para abrir o arquivo. */
  url: string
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
  anexos: Anexo[]
  frequencia?: Frequencia
  fimRecorrencia?: FimRecorrencia
}

/**
 * O que o formulário devolve para criar ou editar: as referências vão por id.
 * Os anexos não entram aqui: sobem por uma rota própria, um arquivo por vez.
 */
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
  recorrente: boolean
  frequencia?: Frequencia
  fimRecorrencia?: FimRecorrencia
}

export type FiltrosLancamentos = {
  /** Mês em ISO (aaaa-mm). Sem ele, a listagem traz todos os meses. */
  mes?: string
  /** Data inicial em ISO (aaaa-mm-dd), inclusiva. Junto com `ate`, tem prioridade sobre `mes`. */
  de?: string
  /** Data final em ISO (aaaa-mm-dd), inclusiva. */
  ate?: string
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
  /** Entradas pendentes. */
  aReceber: number
  /** Saídas e planejados pendentes. */
  aPagar: number
}

export type BuscaDeLancamentos = {
  lancamentos: Lancamento[]
  total: number
  metricas: MetricasDeLancamentos
}
