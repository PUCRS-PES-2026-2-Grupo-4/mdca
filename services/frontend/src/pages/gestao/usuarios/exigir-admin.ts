import type { QueryClient } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'
import { usuarioQueryOptions } from '../../../api/services/auth/obter-usuario.ts'

type Contexto = {
  context: { queryClient: QueryClient }
}

/**
 * `beforeLoad` da tela de usuários. Roda depois de `exigirSessao('gestao')` (rota pai), então
 * já há sessão: aqui só falta o papel. Quem não é admin volta para o início da gestão.
 * O auth-service confere o papel de novo em cada chamada; esta guarda só evita a tela vazia.
 */
export async function exigirAdmin({ context }: Contexto): Promise<void> {
  const usuario = await context.queryClient.ensureQueryData(usuarioQueryOptions())

  if (!usuario.papeis.includes('admin')) throw redirect({ to: '/gestao/visao-geral' })
}
