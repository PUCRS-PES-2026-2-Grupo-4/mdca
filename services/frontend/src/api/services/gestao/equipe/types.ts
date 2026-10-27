export type PessoaFields = {
    cpf: string
    nome: string
    nascimento: string | null
    sexo: string | null
    raca: string | null
    estadoCivil: string | null
    telefoneFixo: string | null
    celular: string | null
    email: string | null
    identidadeRg: string | null
    identidadeEmissao: string | null
    identidadeOrgao: string | null
    pis: string | null
    enderecoCep: string | null
    enderecoBairro: string | null
    enderecoNumero: string | null
    nomePai: string | null
    nomeMae: string | null
    escolaridadeNivel: string | null
    escolaridadeInstituicao: string | null
    escolaridadeCurso: string | null
}

//Funcionario tipo de Pessoa
export type Funcionario = PessoaFields & {
    cnpj: string | null
    ctps: string | null
    projetos: { id: number, nome: string }[] // somente leitura
}

//pra nao aparecer tudo de funcionario
export type FuncionarioResumo = {
    cpf: string
    nome: string
    email: string | null
    celular: string | null
    totalProjetos: number
}

//dados obrigatorios
export type NovoFuncionario =
    Pick<PessoaFields, 'cpf' | 'nome'> &
    Partial<Omit<PessoaFields, 'cpf' | 'nome'>> & {
        cnpj?: string | null
        ctps?: string | null
    }

// O cpf vai na URL e não eh editavel
export type AtualizarFuncionario = Omit<NovoFuncionario, 'cpf'>

export type FiltrosEquipe = {
    search?: string
    projetoId?: number
    semProjeto?: boolean
    atividadeId?: number
    sexo?: string
    escolaridadeNivel?: string
    enderecoBairro?: string
    tipoVinculo?: 'clt' | 'pj'
    page?: number
    pageSize?: number
    sort?: string
}

export type EquipeBusca = {
    equipe: FuncionarioResumo[]
    count: number
    page: number
    pageSize: number
    metrics: { semProjeto: number, clt: number, pj: number }
}