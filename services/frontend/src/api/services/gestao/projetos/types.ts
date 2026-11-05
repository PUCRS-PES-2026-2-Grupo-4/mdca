export type Projeto = {
    id: number,
    nome: string,
    tipo: string,
    dataInicio: string,
    dataFim?: string,
    financiadorCnpj: string,
    totalParticipantes: number
}

export type NovoProjeto = {
    nome: string
    dataInicio: string
    dataFim?: string | undefined
    tipo: string
    financiadorCnpj?: string | undefined
}

export type FiltrosProjeto = {
    nome?: string
    periodo?: Date | null
    tipo?: string[]
    financiadorCnpj?: string[]
}

export type Financiador = {
    nome: string
    cnpj: string
}