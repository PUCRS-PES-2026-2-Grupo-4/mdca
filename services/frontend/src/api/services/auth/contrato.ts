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

/** Resposta de sucesso que só traz um texto (`{ "message": "..." }`). */
export type MessageDto = {
  message: string
}

/** POST /password-reset/request. `altcha` é o payload do widget de captcha (base64). */
export type PasswordResetRequestDto = {
  email: string
  altcha: string
}

/**
 * 202 do POST /password-reset/request: igual exista ou não o e-mail. O 429 traz
 * `{ "error", "retry_after_seconds" }`.
 */
export type PasswordResetRequestedDto = {
  message: string
  retry_after_seconds: number
}

export type PasswordResetVerifyDto = {
  email: string
  code: string
}

export type PasswordResetTokenDto = {
  reset_token: string
  /** Segundos até o token vencer. */
  expires_in: number
}

export type PasswordResetConfirmDto = {
  reset_token: string
  password: string
}

export type SmtpSecurityDto = 'starttls' | 'tls' | 'none'

/** GET/PUT /settings/smtp (só admin). A senha nunca volta: só `password_set`. */
export type SmtpSettingsDto = {
  configured: boolean
  host: string
  port: number
  security: SmtpSecurityDto
  username: string
  from_email: string
  from_name: string
  password_set: boolean
  updated_at: string | null
}

/** PUT /settings/smtp. `password` vazio mantém a senha guardada. */
export type SmtpSettingsUpdateDto = {
  host: string
  port: number
  security: SmtpSecurityDto
  username: string
  password: string
  from_email: string
  from_name: string
}
