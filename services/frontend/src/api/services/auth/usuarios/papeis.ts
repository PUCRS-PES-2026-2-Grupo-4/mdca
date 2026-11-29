import type { UserRoleDto, UserStatusDto } from '../contrato.ts'
import type { Papel, StatusDoUsuario } from '../types.ts'

/** Caminho inverso de `adaptar-usuario.ts`: o que a tela escolhe, como o auth-service espera. */
export const PAPEL_PARA_DTO: Record<Papel, UserRoleDto> = {
  financeiro: 'finance',
  gestao: 'management',
  admin: 'admin',
}

export const STATUS_PARA_DTO: Record<StatusDoUsuario, UserStatusDto> = {
  ativo: 'active',
  inativo: 'inactive',
  banido: 'banned',
}
