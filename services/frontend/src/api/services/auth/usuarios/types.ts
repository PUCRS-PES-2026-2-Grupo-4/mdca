import type { Papel } from '../types.ts'

/** Campos do cadastro de usuário. O cadastro (POST /register) aceita um único papel; outros entram depois por PATCH /users/{id}/role. */
export type NovoUsuario = {
  nome: string
  email: string
  senha: string
  papel: Papel
}
