import type { AuditChangeDto, AuditEntryDto } from '../contrato.ts'
import type { CampoAuditado, Mudanca, RegistroDeAuditoria } from './types.ts'

const CAMPOS: Record<string, CampoAuditado> = {
  description: 'descricao',
  type: 'tipo',
  status: 'status',
  amount: 'valor',
  date: 'data',
  category: 'categoria',
  project: 'projeto',
  account: 'conta',
  partner: 'parceiro',
  notes: 'observacoes',
  recurrence: 'recorrencia',
}

/** Campo que o frontend ainda não conhece fica de fora, em vez de aparecer sem rótulo. */
function paraMudancas(dtos: AuditChangeDto[]): Mudanca[] {
  return dtos.flatMap((dto) => {
    const campo = CAMPOS[dto.field]

    return campo ? [{ campo, de: dto.from, para: dto.to }] : []
  })
}

export function paraRegistroDeAuditoria(dto: AuditEntryDto): RegistroDeAuditoria {
  return {
    id: dto.id,
    quando: dto.at,
    usuario: { id: dto.user.id, nome: dto.user.name, email: dto.user.email },
    acao: dto.action,
    lancamento: { id: dto.transaction.id, descricao: dto.transaction.description, excluido: dto.transaction.deleted },
    motivo: dto.reason,
    mudancas: paraMudancas(dto.changes),
  }
}
