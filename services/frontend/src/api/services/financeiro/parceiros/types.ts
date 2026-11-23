export type Parceiro = {
  id: number
  nome: string
  recorrente: boolean
  tipo: string
  total: string
  contribuicoes: number
  ultima: string
  projetos: string
  email: string
  telefone: string
  contribuicoesPorMes: { mes: string; valor: number }[]
  historico: { data: string; descricao: string; valor: string }[]
}

/** O contrato de `POST /partners` (2.3) só aceita o nome. */
export type NovoParceiro = { nome: string }

/** O que `POST /partners` devolve: o lookup do parceiro criado. */
export type ParceiroCriado = { id: number; nome: string }
