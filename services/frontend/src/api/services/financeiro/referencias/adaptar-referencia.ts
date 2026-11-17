import type { CategoryDto, LookupDto } from '../contrato.ts'
import type { Categoria, Referencia } from './types.ts'

export function paraReferencia(dto: LookupDto): Referencia {
  return { id: dto.id, nome: dto.name }
}

export function paraCategoria(dto: CategoryDto): Categoria {
  return { id: dto.id, nome: dto.name, tipo: dto.kind }
}
