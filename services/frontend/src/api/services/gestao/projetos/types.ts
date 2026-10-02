export type Projeto = {
    id: number,
    nome: string,
    tipo: string,
    /* O back usa esses nomes e o outro tipo do front usa camelCase
       por enquanto vai ter os dois mas deve ter uma maneira bonita de lidar com isso*/
    data_inicio: string,
    data_fim: string,
    financiador_cnpj: string,
    /* Fim da coisa feia*/
    dataInicio: string,
    dataFim: string,
    financiadorCnpj: string, // GS: na verdade o back nem retorna o cnpj e sim o nome...
    educandos: number
}

export type NovoProjeto = {
    nome: string
    /* O back usa esses nomes e o outro tipo do front usa camelCase
       por enquanto vai ter os dois mas deve ter uma maneira bonita de lidar com isso*/
    data_inicio?: string,
    data_fim?: string,
    financiador_cnpj?: string,
    /* Fim da coisa feia*/
    dataInicio: string
    dataFim?: string | undefined
    tipo: string
    financiadorCnpj?: string | undefined
}