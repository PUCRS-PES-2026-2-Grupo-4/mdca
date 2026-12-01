/** Contrato: docs/api/gestao-rotas.md (seção Projetos). */

export type SituacaoProjeto = 'nao_iniciado' | 'em_andamento' | 'encerrado'

export type Projeto = {
  id: number
  nome: string
  tipo: string | null
  dataInicio: string
  dataFim: string | null
  /** Calculada pelo backend a partir das datas. */
  situacao: SituacaoProjeto
  financiadorCnpj: string | null
  financiadorNome: string | null
  totalParticipantes: number
}

/** Entrada do formulário. As datas podem vir em DD/MM/AAAA: o service converte para ISO. */
export type NovoProjeto = {
  nome: string
  dataInicio: string
  dataFim?: string | null
  tipo?: string | null
  financiadorCnpj?: string | null
}

export type FiltrosProjeto = {
  /** Parte do nome, sem diferenciar maiúsculas. */
  nome?: string
  /** Qualquer dia do mês: projetos ativos em algum dia desse mês. */
  periodo?: Date | null
  tipo?: string[]
  financiadorCnpj?: string[]
}

export type Financiador = {
  cnpj: string
  nome: string
  representante: string | null
  telefone: string | null
  enderecoCep: string | null
  enderecoBairro: string | null
  enderecoNumero: string | null
}

/** Corpo do POST (com `cnpj`) e do PUT. Só `nome` é obrigatório. */
export type NovoFinanciador = Pick<Financiador, 'nome'> & Partial<Omit<Financiador, 'cnpj' | 'nome'>>
