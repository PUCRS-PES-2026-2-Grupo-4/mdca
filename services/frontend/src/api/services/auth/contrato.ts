/**
 * Formato das respostas do auth-service (`services/auth-service/docs/swagger.yaml`).
 * Só os services desta pasta conhecem estes tipos; as telas usam os de `types.ts`.
 */
export type LoginRequestDto = {
  email: string
  password: string
}

export type TokenPairDto = {
  access_token: string
  refresh_token: string
}

export type TokenRequestDto = {
  refresh_token: string
}

export type UserRoleDto = 'finance' | 'management' | 'admin'

export type UserStatusDto = 'active' | 'inactive' | 'banned'

export type UserDto = {
  id: number
  username: string
  email: string
  roles: UserRoleDto[]
  status: UserStatusDto
  created_at: string
  updated_at: string
}

export type RegisterRequestDto = {
  username: string
  email: string
  password: string
  role: UserRoleDto
}

export type ListUsersDto = {
  users: UserDto[]
  total: number
  limit: number
  offset: number
}

export type UpdateUserResultDto = {
  message: string
  user: UserDto
}

export type RegisterResultDto = {
  message: string
  user: UserDto
}
