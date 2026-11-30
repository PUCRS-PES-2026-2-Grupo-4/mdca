import type { QueryClient } from '@tanstack/react-query'
import type { StaticDataRouteOption } from '@tanstack/react-router'
import type { MotivoDoEncerramento } from './api/client/sessao.ts'
import type { LoginSearch } from './pages/login/route.tsx'

/** O que `levarAoLogin` usa do roteador do app. */
export type Roteador = {
  state: {
    location: { href: string }
    matches: readonly { staticData?: StaticDataRouteOption }[]
  }
  navigate: (opcoes: { to: '/login'; search: LoginSearch }) => Promise<void>
}

/**
 * Alguma rota casada (a atual ou uma acima dela) só abre com sessão. As rotas de layout dos
 * módulos, que usam `exigirSessao`, marcam isso com `staticData: { exigeSessao: true }`.
 */
export function exigeSessao(matches: Roteador['state']['matches']): boolean {
  return matches.some((match) => match.staticData?.exigeSessao === true)
}

/**
 * Ouvinte de `aoEncerrarSessao` do app: a sessão caiu sem o usuário sair nesta aba (refresh token
 * recusado, 401 mesmo com o token renovado, ou fim da sessão em outra aba), então volta ao login.
 *
 * Telas que não pedem sessão (login, galeria de componentes...) ficam onde estão: a sessão cair não
 * muda nada nelas. O cache é limpo só depois de sair da tela, para ela não buscar tudo de novo
 * sem token.
 */
export async function levarAoLogin(
  motivo: MotivoDoEncerramento,
  router: Roteador,
  queryClient: Pick<QueryClient, 'clear'>,
): Promise<void> {
  const { location, matches } = router.state
  if (!exigeSessao(matches)) return

  // Expirou: avisa e guarda onde o usuário estava. Saiu em outra aba: como o botão de sair,
  // login sem aviso e sem voltar para cá.
  const search: LoginSearch = motivo === 'expirada' ? { redirect: location.href, sessao: 'expirada' } : {}
  await router.navigate({ to: '/login', search })
  queryClient.clear()
}
