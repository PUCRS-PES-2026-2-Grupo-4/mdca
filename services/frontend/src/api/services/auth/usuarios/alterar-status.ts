import { api } from '../../../client/index.ts'
import { paraUsuario } from '../adaptar-usuario.ts'
import type { UpdateUserResultDto } from '../contrato.ts'
import type { StatusDoUsuario, Usuario } from '../types.ts'
import { STATUS_PARA_DTO } from './papeis.ts'

/** PATCH /users/{id}/status — só administrador. Desativar é o "excluir" da tela: dá para reativar. */
export async function alterarStatus(id: number, status: StatusDoUsuario): Promise<Usuario> {
  const resposta = await api.patch<UpdateUserResultDto>(`/auth/users/${id}/status`, {
    status: STATUS_PARA_DTO[status],
  })

  return paraUsuario(resposta.user)
}
