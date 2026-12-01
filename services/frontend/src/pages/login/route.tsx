import { createRoute } from '@tanstack/react-router'
import { rootRoute } from '../../root-route.tsx'
import { sairSeLogado } from '../exigir-sessao.ts'
import Login from './index.tsx'

export type LoginSearch = {
  /** URL do app que mandou o usuário para o login: é para onde ele volta depois de entrar. */
  redirect?: string
  /** `expirada`: a sessão caiu sozinha e o login explica o motivo. */
  sessao?: 'expirada'
  /** `redefinida`: o usuário acabou de trocar a senha pela recuperação e o login confirma. */
  senha?: 'redefinida'
}

export const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'login',
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
    sessao: search.sessao === 'expirada' ? 'expirada' : undefined,
    senha: search.senha === 'redefinida' ? 'redefinida' : undefined,
  }),
  // Quem já está logado não vê o login de novo: vai para o seu módulo.
  beforeLoad: sairSeLogado,
  component: Login,
})
