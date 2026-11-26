export type AcaoDeAuditoria = 'criado' | 'editado' | 'excluido' | 'cancelado' | 'reativado' | 'restaurado' | 'pago'

export type Mudanca = {
  campo: string
  rotulo: string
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
    tipo: string
    rotulo: string
    id: string
    descricao: string
    excluido: boolean
  }
  motivo: string | null
  mudancas: Mudanca[]
}

export type FiltrosDeAuditoria = {
  acoes: AcaoDeAuditoria[]
  tipos: string[]
  busca?: string
  entidadeId?: string
  /** `yyyy-mm-dd`. */
  de?: string
  /** `yyyy-mm-dd`. */
  ate?: string
}

export type RespostaDeAuditoria = {
  registros: RegistroDeAuditoria[]
  total: number
  totaisPorAcao: Record<AcaoDeAuditoria, number>
}

export type RespostaDaApi = {
  entries: {
    id: number
    at: string
    user: { id: number; name: string; email: string | null }
    action: AcaoDeAuditoria
    entity: {
      domain: string
      type: string
      label: string
      id: string
      description: string
      deleted: boolean
    }
    reason: string | null
    changes: { field: string; label: string; from: string | null; to: string | null }[]
  }[]
  count: number
  totals: Record<AcaoDeAuditoria, number>
}