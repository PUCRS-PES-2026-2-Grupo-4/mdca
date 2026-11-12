/** Contrato: docs/api/gestao-rotas.md (seção Educandos). */
import type { PessoaFields, PessoaInput, ProjetoRef } from '../pessoa.ts'

export type StatusEducando = 'ativo' | 'inativo'

export type Responsavel = {
  cpf: string
  nome: string
  rg: string | null
  profissao: string | null
  tipoTrabalho: string | null
  localTrabalho: string | null
  telefoneTrabalho: string | null
  escolaridade: string | null
  /** Parentesco com o educando (Mãe, Pai, Avó...). */
  vinculo: string | null
}

/** O "Contato" da tela é o `celular` do próprio educando. */
export type Educando = PessoaFields & {
  status: StatusEducando
  dataIngresso: string | null
  observacoes: string | null
  situacaoSocioeconomica: string | null
  numPessoasFamilia: number | null
  /** Dinheiro em string decimal (`"1850.50"`). */
  rendaFamiliar: string | null
  programaTransferencia: string | null
  tipoMoradia: string | null
  motivoIngresso: string | null
  responsaveis: Responsavel[]
  projetos: ProjetoRef[]
}

/** Responsável dentro da entrada do educando: só CPF e nome são obrigatórios. */
export type ResponsavelInput = Pick<Responsavel, 'cpf' | 'nome'> & Partial<Omit<Responsavel, 'cpf' | 'nome'>>

/** Corpo do PUT (o CPF vai no caminho). As listas substituem as atuais; omitidas = vazias. */
export type AtualizarEducando = PessoaInput & {
  nascimento: string
  status?: StatusEducando
  dataIngresso?: string | null
  observacoes?: string | null
  situacaoSocioeconomica?: string | null
  numPessoasFamilia?: number | null
  rendaFamiliar?: string | null
  programaTransferencia?: string | null
  tipoMoradia?: string | null
  motivoIngresso?: string | null
  responsaveis?: ResponsavelInput[]
  projetoIds?: number[]
}

/** Corpo do POST. */
export type NovoEducando = AtualizarEducando & { cpf: string }
