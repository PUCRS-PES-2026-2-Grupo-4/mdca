export type TipoLancamento = 'entrada' | 'saida' | 'planejado'
export type StatusLancamento = 'pago' | 'pendente' | 'cancelado'
export type Frequencia = 'mensal' | 'quinzenal' | 'semanal'

export type FimRecorrencia = {
  modo: 'nunca' | 'ocorrencias' | 'data'
  valor?: string
}

export type Lancamento = {
  id: string
  descricao: string
  tipo: TipoLancamento
  /** Valor absoluto; o sinal vem do tipo. */
  valor: number
  /** Data em ISO (aaaa-mm-dd). */
  data: string
  categoria: string
  projeto: string
  conta: string
  parceiro?: string
  anexos: string[]
  recorrente: boolean
  frequencia?: Frequencia
  fimRecorrencia?: FimRecorrencia
  status: StatusLancamento
  motivo?: string
}

export type NovoLancamento = Omit<Lancamento, 'id'>

export type FiltrosLancamentos = {
  /** Mês em ISO (aaaa-mm). Sem ele, a listagem traz todos os meses. */
  mes?: string
  /** Texto livre, casado com a descrição. */
  busca?: string
  tipos?: TipoLancamento[]
  status?: StatusLancamento[]
  categorias?: string[]
  projetos?: string[]
}

export const CATEGORIAS_RECEITA = ['Doações', 'Patrocínio', 'Editais', 'Serviços', 'Eventos']
export const CATEGORIAS_DESPESA = ['Pessoal', 'Infra', 'Marketing', 'Operações', 'Material']
export const CATEGORIAS = [...CATEGORIAS_RECEITA, ...CATEGORIAS_DESPESA]

export const PROJETOS = [
  'Geral',
  'Reforço Escolar',
  'Futsal Comunitário',
  'Inclusão Digital',
  'Saúde em Movimento',
]

export const CONTAS = [
  'Conta Corrente — Banco do Brasil',
  'Poupança — Caixa',
  'Conta PJ — Sicredi',
  'Caixa físico',
]

export const PARCEIROS = [
  'Parceiro A',
  'Igreja São José',
  'Empresa Beta Ltda',
  'Instituto Horizonte',
  'Maria Oliveira (PF)',
]
