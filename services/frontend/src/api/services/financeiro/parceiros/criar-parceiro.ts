import { api } from '../../../client/index.ts'
import type { NovoParceiro, Parceiro } from './types.ts'

// Formato que o backend devolve. AJUSTE os campos quando o contrato existir.
type PartnerDto = {
  id: number
  name: string
  type: string
  recurring: boolean
  total: string
  contributions: number
  last_contribution: string
  projects: string
}

// Formato que o backend espera receber.
type PartnerInput = {
  name: string
  type: string
  recurring: boolean
  projects: string
}

const paraPartnerInput = (dados: NovoParceiro): PartnerInput => ({
  name: dados.nome,
  type: dados.tipo,
  recurring: dados.recorrente,
  projects: dados.projetos,
})

const paraParceiro = (dto: PartnerDto): Parceiro => ({
  id: dto.id,
  nome: dto.name,
  tipo: dto.type,
  recorrente: dto.recurring,
  total: dto.total,
  contribuicoes: dto.contributions,
  ultima: dto.last_contribution,
  projetos: dto.projects,
})

/** POST /partners: cria um parceiro. */
export async function criarParceiro(dados: NovoParceiro): Promise<Parceiro> {
  return paraParceiro(await api.post<PartnerDto>('/financeiro/partners', paraPartnerInput(dados)))
}
