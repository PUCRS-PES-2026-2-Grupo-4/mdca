import { queryOptions } from '@tanstack/react-query'
import { api } from '../../../client/index.ts'
import { paraUsuario } from '../adaptar-usuario.ts'
import type { ListUsersDto } from '../contrato.ts'
import type { Usuario } from '../types.ts'

const POR_PAGINA = 100

/** GET /users — só administrador. O auth-service pagina; a tela quer todos, então lê página a página. */
export async function lerUsuarios(signal?: AbortSignal): Promise<Usuario[]> {
  const usuarios: Usuario[] = []

  for (;;) {
    const pagina = await api.get<ListUsersDto>('/auth/users', {
      query: { limit: POR_PAGINA, offset: usuarios.length },
      signal,
    })
    usuarios.push(...pagina.users.map(paraUsuario))
    if (pagina.users.length === 0 || usuarios.length >= pagina.total) return usuarios
  }
}

export function usuariosQueryOptions() {
  return queryOptions({
    queryKey: ['auth', 'usuarios'] as const,
    queryFn: ({ signal }) => lerUsuarios(signal),
  })
}
