import type { PessoaFields, PessoaInput } from '../../../api/services/gestao/pessoa.ts'

/**
 * Campos de `pessoa` que Educandos e Equipe editam nas seções opcionais do formulário. Nome,
 * CPF, nascimento, celular e e-mail ficam na identificação de cada tela.
 */
export const CAMPOS_PESSOA = [
  'sexo',
  'raca',
  'estadoCivil',
  'nomeMae',
  'nomePai',
  'identidadeRg',
  'identidadeOrgao',
  'identidadeEmissao',
  'pis',
  'telefoneFixo',
  'enderecoCep',
  'enderecoBairro',
  'enderecoNumero',
  'escolaridadeNivel',
  'escolaridadeInstituicao',
  'escolaridadeCurso',
] as const

export type CampoPessoa = (typeof CAMPOS_PESSOA)[number]

/** Tamanho máximo de cada campo no backend (`schemas/pessoa.py`); a data não tem. */
export const LIMITES_PESSOA: Record<CampoPessoa, number | undefined> = {
  sexo: 20,
  raca: 50,
  estadoCivil: 50,
  nomeMae: 100,
  nomePai: 100,
  identidadeRg: 20,
  identidadeOrgao: 20,
  identidadeEmissao: undefined,
  pis: 20,
  telefoneFixo: 20,
  enderecoCep: 10,
  enderecoBairro: 100,
  enderecoNumero: 10,
  escolaridadeNivel: 50,
  escolaridadeInstituicao: 100,
  escolaridadeCurso: 100,
}

/** Os campos como o formulário os guarda: texto, vazio quando não há valor. */
export type CamposPessoaForm = Record<CampoPessoa, string>

/** Texto do formulário como valor do corpo: aparado, e vazio vira `null` (o PUT substitui tudo). */
export function textoOuNulo(texto: string): string | null {
  return texto.trim() || null
}

export function camposPessoaVazios(): CamposPessoaForm {
  return Object.fromEntries(CAMPOS_PESSOA.map((campo) => [campo, ''])) as CamposPessoaForm
}

export function camposPessoaDe(pessoa: PessoaFields): CamposPessoaForm {
  return Object.fromEntries(CAMPOS_PESSOA.map((campo) => [campo, pessoa[campo] ?? ''])) as CamposPessoaForm
}

export function camposPessoaParaEntrada(form: CamposPessoaForm): Pick<PessoaInput, CampoPessoa> {
  return Object.fromEntries(CAMPOS_PESSOA.map((campo) => [campo, textoOuNulo(form[campo])])) as Pick<
    PessoaInput,
    CampoPessoa
  >
}

export const SEXOS = ['Feminino', 'Masculino', 'Outro']

/** Categorias de cor ou raça do IBGE. */
export const RACAS = ['Branca', 'Preta', 'Parda', 'Amarela', 'Indígena']

export const ESTADOS_CIVIS = ['Solteiro(a)', 'Casado(a)', 'União estável', 'Divorciado(a)', 'Viúvo(a)']

export const ESCOLARIDADES = [
  'Ensino Fundamental Incompleto',
  'Ensino Fundamental Completo',
  'Ensino Médio Incompleto',
  'Ensino Médio Completo',
  'Superior Incompleto',
  'Superior Completo',
  'Pós-Graduação',
]

/**
 * Opções de um select cujo campo é texto livre no backend: "Não informado" (vazio), a lista e,
 * se o valor salvo estiver fora dela, ele também, para não sumir do select.
 */
export function opcoesComAtual(valores: string[], atual: string) {
  const lista = atual && !valores.includes(atual) ? [...valores, atual] : valores
  return [{ value: '', label: 'Não informado' }, ...lista.map((valor) => ({ value: valor, label: valor }))]
}
