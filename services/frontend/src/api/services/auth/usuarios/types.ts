import type { Papel } from '../types.ts'

/** Campos do cadastro de usuário. O auth-service guarda um papel por cadastro. */
export type NovoUsuario = {
  nome: string
  email: string
  senha: string
  papel: Papel
}
