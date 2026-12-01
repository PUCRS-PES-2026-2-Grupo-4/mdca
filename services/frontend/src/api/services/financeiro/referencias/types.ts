/** Um item de referência do financeiro: o que os selects e os filtros oferecem. */
export type Referencia = {
  id: number
  nome: string
}

/** Conta no select do lançamento: todo lançamento usa uma conta do próprio projeto. */
export type ContaDeReferencia = Referencia & { projetoId: number }

export type TipoDeCategoria = 'receita' | 'despesa'

export type Categoria = Referencia & {
  /** Receita só entra em lançamentos de entrada; despesa, nos de saída e planejados. */
  tipo: TipoDeCategoria
}

export type Referencias = {
  categorias: Categoria[]
  projetos: Referencia[]
  contas: ContaDeReferencia[]
  parceiros: Referencia[]
}

/** As referências mudam pouco: a tela pode reaproveitar a resposta por um bom tempo. */
export const VALIDADE_DAS_REFERENCIAS = 30 * 60 * 1000
