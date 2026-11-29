import { api } from '../../../client/index.ts'
import type { RegisterRequestDto, RegisterResultDto } from '../contrato.ts'
import { paraUsuario } from '../adaptar-usuario.ts'
import type { Usuario } from '../types.ts'
import { PAPEL_PARA_DTO } from './papeis.ts'
import type { NovoUsuario } from './types.ts'

/**
 * POST /register — só administrador. Cadastra o usuário sem abrir sessão para ele:
 * quem cadastra continua com a própria sessão, e o novo usuário entra pelo login.
 */
export async function criarUsuario({ nome, email, senha, papel }: NovoUsuario): Promise<Usuario> {
  const corpo: RegisterRequestDto = {
    username: nome.trim(),
    email: email.trim(),
    password: senha,
    role: PAPEL_PARA_DTO[papel],
  }
  const resposta = await api.post<RegisterResultDto>('/auth/register', corpo)

  return paraUsuario(resposta.user)
}
