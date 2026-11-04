export type Projeto = {
    id: number,
    nome: string,
    tipo: string,
    dataInicio: string,
    dataFim?: string,
    financiadorCnpj: string, // GS: na verdade o back nem retorna o cnpj e sim o nome...
    totalParticipantes: number
}

export type NovoProjeto = {
    nome: string
    dataInicio: string
    dataFim?: string | undefined
    tipo: string
    financiadorCnpj?: string | undefined
}

export type Financiador = {
    nome: string
    cnpj: string
}