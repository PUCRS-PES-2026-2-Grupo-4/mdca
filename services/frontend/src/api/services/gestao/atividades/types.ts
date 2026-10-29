export type Presenca = boolean | null // null eh para quando ainda não registrada

export type PapelPessoa = 'educando' | 'funcionario'

export type Atividade = {
    id: number
    titulo: string
    dataHora: string
    projetoId: number | null 
    projetoNome: string | null
    totalParticipantes: number
    totalPresentes: number
}

export type ParticipanteAtividade = {
    cpf: string
    nome: string
    papeis: PapelPessoa[]
    presenca: Presenca
}

export type AtividadeDetalhe = Atividade & {
    participantes: ParticipanteAtividade[]
}

export type NovaAtividade = {
    titulo: string
    dataHora: string
    projetoId?: number | null | undefined
    participantes?: { cpf: string, presenca?: Presenca | undefined }[] | undefined
}