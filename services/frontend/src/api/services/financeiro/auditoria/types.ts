export type AcaoDeAuditoria = 'criado' | 'editado' | 'cancelado' | 'reativado' | 'excluido' | 'restaurado' | 'pago'

/** Campo de um lançamento que uma edição pode mudar. */
export type CampoAuditado =
  | 'descricao'
  | 'tipo'
  | 'status'
  | 'valor'
  | 'data'
  | 'categoria'
  | 'projeto'
  | 'conta'
  | 'parceiro'
  | 'observacoes'
  | 'recorrencia'

/**
 * Um campo que a ação mudou, em toda ação: no criado `de` é `null`, no excluído `para`.
 * Os valores chegam como texto: `valor` em decimal (`"4320.00"`), `data` em ISO e as
 * referências já pelo nome.
 */
export type Mudanca = {
  campo: CampoAuditado
  de: string | null
  para: string | null
}

export type RegistroDeAuditoria = {
  id: number
  /** Data e hora, RFC 3339 com fuso. */
  quando: string
  usuario: { id: number | null; nome: string; email: string }
  acao: AcaoDeAuditoria
  lancamento: {
    id: number
    /** Descrição no momento da ação. */
    descricao: string
    /** O lançamento está excluído agora: dá para restaurar. */
    excluido: boolean
  }
  /** Motivo de cancelar ou excluir. */
  motivo: string | null
  /** Antes → depois de cada campo que a ação mudou. */
  mudancas: Mudanca[]
}

export type FiltrosDeAuditoria = {
  /** Vazio ou ausente: todas as ações. */
  acoes?: AcaoDeAuditoria[]
  /** ISO aaaa-mm-dd, inclusivo. */
  de?: string
  ate?: string
  /** Na descrição do lançamento e no usuário. */
  busca?: string
}

export type BuscaDeAuditoria = {
  registros: RegistroDeAuditoria[]
  total: number
  /** Quantos registros cada ação traria com os outros filtros (ignora `acoes`). */
  totaisPorAcao: Record<AcaoDeAuditoria, number>
}
