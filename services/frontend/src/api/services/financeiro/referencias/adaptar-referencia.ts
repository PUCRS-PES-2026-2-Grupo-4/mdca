import type { AccountLookupDto, CategoryDto, LookupDto } from '../contrato.ts'
import type { Categoria, ContaDeReferencia, Referencia } from './types.ts'

export function paraReferencia(dto: LookupDto): Referencia {
  return { id: dto.id, nome: dto.name }
}

export function paraContaDeReferencia(dto: AccountLookupDto): ContaDeReferencia {
  return { id: dto.id, nome: dto.name, projetoId: dto.projectId }
}

export function paraCategoria(dto: CategoryDto): Categoria {
  return { id: dto.id, nome: dto.name, tipo: dto.kind }
}
