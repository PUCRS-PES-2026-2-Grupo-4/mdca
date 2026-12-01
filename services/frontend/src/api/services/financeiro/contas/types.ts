/** Conta bancária ou caixa de um projeto: todo lançamento sai de uma delas. */
export type Conta = {
  id: number
  projetoId: number
  nome: string
  banco: string
  agencia: string
  numero: string
}

/** O que o formulário envia. O projeto vai na URL e não muda depois de criada. */
export type DadosDaConta = Omit<Conta, 'id' | 'projetoId'>

export type NovaConta = DadosDaConta & { projetoId: number }

/** Limites do backend (colunas `VARCHAR`), contados em caracteres. */
export const LIMITES_DA_CONTA = { nome: 120, banco: 120, agencia: 40, numero: 40 } as const
