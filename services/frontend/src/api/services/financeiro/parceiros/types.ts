export type Parceiro = {
  id: number
  nome: string
  recorrente: boolean
  tipo: string
  total: string
  contribuicoes: number
  ultima: string
  projetos: string
  email?: string
  telefone?: string
  contribuicoesPorMes?: { mes: string; valor: number }[]
  historico?: { data: string; descricao: string; valor: string }[]
}

export type NovoParceiro = Pick<Parceiro, 'nome' | 'tipo' | 'recorrente' | 'projetos' | 'email' | 'telefone'>
