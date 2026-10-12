export type Parceiro = {
  id: number
  nome: string
  recorrente: boolean
  tipo: string
  total: string
  contribuicoes: number
  ultima: string
  projetos: string
}

export type NovoParceiro = Pick<Parceiro, 'nome' | 'tipo' | 'recorrente' | 'projetos'>
