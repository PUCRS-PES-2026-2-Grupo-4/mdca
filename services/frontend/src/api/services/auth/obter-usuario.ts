import { queryOptions } from '@tanstack/react-query'
import { api } from '../../client/index.ts'
import { paraUsuario } from './adaptar-usuario.ts'
import type { UserDto } from './contrato.ts'
import type { Usuario } from './types.ts'

const CINCO_MINUTOS = 5 * 60 * 1000

/** GET /me — quem é o dono da sessão aberta. */
export async function obterUsuario(signal?: AbortSignal): Promise<Usuario> {
  return paraUsuario(await api.get<UserDto>('/auth/me', { signal }))
}

export function usuarioQueryOptions() {
  return queryOptions({
    queryKey: ['auth', 'usuario'] as const,
    queryFn: ({ signal }) => obterUsuario(signal),
    staleTime: CINCO_MINUTOS,
  })
}
