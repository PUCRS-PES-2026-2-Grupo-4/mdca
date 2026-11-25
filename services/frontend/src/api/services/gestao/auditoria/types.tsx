export type AcaoDeAuditoria = 'criado' | 'editado' | 'excluido' | 'desvinculado'

export type TipoDeEntidade = 'projeto' | 'educando' | 'funcionario' | 'atividade' | 'participante'

export type Mudanca = {
  campo: string
  de: string | null
  para: string | null
}

export type RegistroDeAuditoria = {
  id: string
  /** ISO 8601 com o offset em que foi registrado: `2026-08-25T14:32:10-03:00`. */
  quando: string
  usuario: { nome: string; email: string | null }
  acao: AcaoDeAuditoria
  entidade: {
    tipo: TipoDeEntidade
    id: string
    descricao: string
    excluido: boolean
  }
  motivo: string | null
  mudancas: Mudanca[]
}

export type FiltrosDeAuditoria = {
  acoes: AcaoDeAuditoria[]
  tipos: TipoDeEntidade[]
  busca?: string
  entidadeId?: string
  // `yyyy-mm-dd`
  de?: string
  //`yyyy-mm-dd`
  ate?: string
}

export type RespostaDeAuditoria = {
  registros: RegistroDeAuditoria[]
  total: number
  totaisPorAcao: Record<AcaoDeAuditoria, number>
  totaisPorTipo: Record<TipoDeEntidade, number>
}
