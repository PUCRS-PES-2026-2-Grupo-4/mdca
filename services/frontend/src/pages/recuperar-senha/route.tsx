import { createRoute } from '@tanstack/react-router'
import { rootRoute } from '../../root-route.tsx'
import { sairSeLogado } from '../exigir-sessao.ts'
import RecuperarSenha from './index.tsx'

/**
 * Tela pública. Como o login, quem já está logado vai para o seu módulo. As etapas ficam
 * no estado da tela, não na URL: o token de redefinição nunca aparece no endereço.
 */
export const recuperarSenhaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'recuperar-senha',
  beforeLoad: sairSeLogado,
  component: RecuperarSenha,
})
