import { formatarMoeda, isoParaBR } from '../../../../lib/format.ts'
import { paraDataIso, paraNumero } from '../adaptadores.ts'
import type { LookupDto, PartnerInputDto, PartnerPageItemDto } from '../contrato.ts'
import type { NovoParceiro, Parceiro, ParceiroCriado } from './types.ts'

const MES_CURTO = new Intl.DateTimeFormat('pt-BR', { month: 'short' })

/** `2026-03` para o rótulo curto usado no gráfico: `mar.`. */
function mesCurto(mes: string): string {
  return MES_CURTO.format(new Date(`${mes}-01T00:00:00`))
}

/** Parceiro da página (contrato 1.6) para o tipo que as telas usam. */
export function paraParceiro(dto: PartnerPageItemDto): Parceiro {
  return {
    id: dto.id,
    nome: dto.name,
    recorrente: dto.recurring,
    tipo: dto.type,
    total: formatarMoeda(paraNumero(dto.total)),
    contribuicoes: dto.contributions,
    ultima: dto.lastContribution ? isoParaBR(paraDataIso(dto.lastContribution)) : '—',
    projetos: dto.projects.join(', ') || '—',
    email: dto.email,
    telefone: dto.phone,
    contribuicoesPorMes: dto.contributionsByMonth.map((item) => ({
      mes: mesCurto(item.month),
      valor: paraNumero(item.amount),
    })),
    historico: dto.history.map((item) => ({
      data: isoParaBR(paraDataIso(item.date)),
      descricao: item.description,
      valor: formatarMoeda(paraNumero(item.amount)),
    })),
  }
}

/** O que o formulário devolve para o `PartnerInput` do contrato (2.3). */
export function paraPartnerInput(dados: NovoParceiro): PartnerInputDto {
  return { name: dados.nome.trim() }
}

/** Resposta de `POST /partners` para o tipo da tela. */
export function paraParceiroCriado(dto: LookupDto): ParceiroCriado {
  return { id: dto.id, nome: dto.name }
}
