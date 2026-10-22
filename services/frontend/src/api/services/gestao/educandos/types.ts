export type Educando = {
  // pra criar uma pessoa
  cpf: string
  nome: string
  nascimento?: string | undefined
  raca?: string
  estadoCivil?: string
  sexo?: string
  telefoneFixo?: string
  celular?: string
  email?: string
  identidadeRg?: string
  identidadeEmissao?: string | undefined
  identidadeOrgao?: string
  pis?: string
  enderecoCep?: string
  enderecoBairro?: string
  enderecoNumero?: string
  nomePai?: string
  nomeMae?: string
  escolaridadeNivel?: string
  escolaridadeInstituicao?: string
  escolaridadeCurso?: string
  // pra criar um educando
  situacaoSocioeconomica?: string
  numPessoasFamilia?: number
  rendaFamiliar?: number
  programaTransferencia?: string
  tipoMoradia?: string
  motivoIngresso?: string
}

export type NovoEducando = Educando

export type AtualizarEducando = Omit<Educando, 'cpf'>