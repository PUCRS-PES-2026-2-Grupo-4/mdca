/** Tipos comuns a educando e funcionário (contrato: docs/api/gestao-rotas.md). */

export type ProjetoRef = { id: number; nome: string }

/** Campos de `pessoa`. Campo sem valor vem como `null`. CPF só com dígitos. */
export type PessoaFields = {
  cpf: string
  nome: string
  nascimento: string | null
  sexo: string | null
  raca: string | null
  estadoCivil: string | null
  telefoneFixo: string | null
  celular: string | null
  email: string | null
  identidadeRg: string | null
  identidadeEmissao: string | null
  identidadeOrgao: string | null
  pis: string | null
  enderecoCep: string | null
  enderecoBairro: string | null
  enderecoNumero: string | null
  nomePai: string | null
  nomeMae: string | null
  escolaridadeNivel: string | null
  escolaridadeInstituicao: string | null
  escolaridadeCurso: string | null
}

/**
 * Campos de pessoa na entrada (POST/PUT). Só `nome` é obrigatório; o CPF vai no corpo do POST
 * e no caminho do PUT. O PUT substitui o item inteiro: campo omitido vira `null`.
 */
export type PessoaInput = Pick<PessoaFields, 'nome'> & Partial<Omit<PessoaFields, 'cpf' | 'nome'>>
