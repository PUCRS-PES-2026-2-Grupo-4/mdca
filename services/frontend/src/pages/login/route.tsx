import { createRoute, redirect } from '@tanstack/react-router'
import { temSessao } from '../../api/client/sessao.ts'
import { modulosPermitidos } from '../../api/services/auth/modulos.ts'
import { usuarioQueryOptions } from '../../api/services/auth/obter-usuario.ts'
import { rootRoute } from '../../root-route.tsx'
import { INICIO_DO_MODULO } from '../exigir-sessao.ts'
import Login from './index.tsx'

export type LoginSearch = {
  /** URL do app que mandou o usuário para o login: é para onde ele volta depois de entrar. */
  redirect?: string
  /** `expirada`: a sessão caiu sozinha e o login explica o motivo. */
  sessao?: 'expirada'
}

export const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'login',
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
    sessao: search.sessao === 'expirada' ? 'expirada' : undefined,
  }),
  // Quem já está logado não vê o login de novo: vai para o seu módulo.
  beforeLoad: async ({ context }) => {
    if (!temSessao()) return

    const usuario = await context.queryClient.ensureQueryData(usuarioQueryOptions()).catch(() => null)
    const [modulo] = modulosPermitidos(usuario?.papeis ?? [])
    if (modulo) throw redirect({ to: INICIO_DO_MODULO[modulo] })
  },
  component: Login,
})
