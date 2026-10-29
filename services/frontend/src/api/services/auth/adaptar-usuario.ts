import type { UserDto, UserRoleDto, UserStatusDto } from './contrato.ts'
import type { Papel, StatusDoUsuario, Usuario } from './types.ts'

const PAPEIS: Record<UserRoleDto, Papel> = {
  finance: 'financeiro',
  management: 'gestao',
  admin: 'admin',
}

const STATUS: Record<UserStatusDto, StatusDoUsuario> = {
  active: 'ativo',
  inactive: 'inativo',
  banned: 'banido',
}

export function paraUsuario(dto: UserDto): Usuario {
  return {
    id: dto.id,
    nome: dto.username,
    email: dto.email,
    // Papel que o frontend ainda não conhece fica de fora: não libera módulo nenhum.
    papeis: dto.roles.flatMap((papel) => (papel in PAPEIS ? [PAPEIS[papel]] : [])),
    status: STATUS[dto.status] ?? 'inativo',
  }
}
