import { api } from '../../../client/index.ts'
import type { UpdateUserResultDto } from '../contrato.ts'

/**
 * PATCH /users/{id}/password — só administrador, inclusive para a própria senha.
 * A senha atual nunca é lida nem mostrada; trocar a de outra pessoa encerra as sessões dela.
 */
export async function alterarSenha(id: number, senha: string): Promise<void> {
  await api.patch<UpdateUserResultDto>(`/auth/users/${id}/password`, { password: senha })
}
