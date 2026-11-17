/** Contrato: docs/api/gestao-rotas.md (seção Atividades). */

export type Atividade = {
  id: number
  titulo: string
  /** ISO 8601 em UTC (`2026-10-05T14:00:00Z`). */
  dataHora: string
  /** `null` quando a atividade é avulsa. */
  projetoId: number | null
  projetoNome: string | null
  totalParticipantes: number
  totalPresentes: number
}

export type NovaAtividade = {
  titulo: string
  /** ISO 8601; com fuso (ou `Z`) o backend converte para UTC. */
  dataHora: string
  /** Omitido ou `null`: atividade avulsa. */
  projetoId?: number | null
}

/** Pessoa inscrita numa atividade (`participacao_pessoa_atividade`). */
export type ParticipanteAtividade = {
  atividadeId: number
  atividadeTitulo: string
  pessoaCpf: string
  pessoaNome: string
  /** Começa `false` (ausente) ao inscrever. */
  presenca: boolean
}
