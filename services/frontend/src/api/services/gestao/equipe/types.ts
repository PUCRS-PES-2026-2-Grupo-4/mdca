/** Contrato: docs/api/gestao-rotas.md (seção Funcionários, tela Equipe). */
import type { PessoaFields, PessoaInput, ProjetoRef } from '../pessoa.ts'

export type TipoFuncionario = 'clt' | 'pj' | 'voluntario'

export type Funcionario = PessoaFields & {
  tipo: TipoFuncionario | null
  cnpj: string | null
  ctps: string | null
  /** Projetos em que a pessoa participa. */
  projetos: ProjetoRef[]
}

/** Corpo do PUT (o CPF vai no caminho). `projetoIds` substitui os vínculos; omitido = nenhum. */
export type AtualizarFuncionario = PessoaInput & {
  tipo?: TipoFuncionario | null
  cnpj?: string | null
  ctps?: string | null
  projetoIds?: number[]
}

/** Corpo do POST. CPF e CNPJ podem ir com ou sem máscara: o backend guarda só os dígitos. */
export type NovoFuncionario = AtualizarFuncionario & { cpf: string }
