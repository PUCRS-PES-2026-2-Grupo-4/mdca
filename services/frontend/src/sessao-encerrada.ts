import type { QueryClient } from '@tanstack/react-query'
import type { StaticDataRouteOption } from '@tanstack/react-router'
import type { MotivoDoEncerramento } from './api/client/sessao.ts'
import { fecharModaisAbertos } from './components/modals/fechar-na-troca-de-sessao.ts'
import type { exigirSessao } from './pages/exigir-sessao.ts'
import type { LoginSearch } from './pages/login/route.tsx'

export const AVISO_DE_FORMULARIO_FECHADO =
  'Houve um novo login em outra aba. O formulário que estava aberto foi fechado; confira se o registro foi salvo.'

/** O que `tratarFimDaSessao` usa do roteador do app. */
export type Roteador = {
  state: {
    location: { href: string }
    matches: readonly { staticData?: StaticDataRouteOption }[]
  }
  navigate: (opcoes: { to: '/login'; search: LoginSearch }) => Promise<void>
  invalidate: () => Promise<void>
}

/**
 * Opções de uma rota que só abre com sessão: a guarda (`exigirSessao`) no `beforeLoad` e a marca
 * `staticData.exigeSessao`, que diz ao app para levar ao login quando a sessão cai nessa tela. Use
 * sempre assim (`...protegidaPor(exigirSessao('financeiro'))`), para uma não vir sem a outra.
 */
export function protegidaPor(guarda: ReturnType<typeof exigirSessao>) {
  return { beforeLoad: guarda, staticData: { exigeSessao: true } }
}

/**
 * Alguma rota casada (a atual ou uma acima dela) só abre com sessão: tem a marca que
 * `protegidaPor` põe.
 */
export function exigeSessao(matches: Roteador['state']['matches']): boolean {
  return matches.some((match) => match.staticData?.exigeSessao === true)
}

/**
 * Ouvinte de `aoEncerrarSessao` do app: a sessão desta aba acabou sem o usuário sair nela.
 *
 * - `trocada` (login de novo em outra aba, talvez com outro usuário): os dados em cache e o que
 *   estava sendo preenchido são do usuário anterior. Fecha os modais abertos (com `avisar`, se
 *   algum era formulário, mesmo um que estava salvando), zera o cache, que busca de novo o que
 *   está na tela com o token novo, e roda de novo as guardas das rotas, que carregam o usuário
 *   novo e o levam aonde ele pode ir. Numa tela que não pede sessão (ex.: o login de uma aba que
 *   já tinha saído), nada muda: ela não segue o login feito em outra aba.
 * - `expirada` ou `saiu`: volta ao login. Telas que não pedem sessão (login, galeria de
 *   componentes...) ficam onde estão: a sessão cair não muda nada nelas. O cache é limpo só depois
 *   de sair da tela, para ela não buscar tudo de novo sem token.
 */
export async function tratarFimDaSessao(
  motivo: MotivoDoEncerramento,
  router: Roteador,
  queryClient: Pick<QueryClient, 'clear' | 'resetQueries'>,
  avisar: (mensagem: string) => void = () => {},
): Promise<void> {
  if (!exigeSessao(router.state.matches)) return

  if (motivo === 'trocada') {
    if (fecharModaisAbertos()) avisar(AVISO_DE_FORMULARIO_FECHADO)
    void queryClient.resetQueries()
    await router.invalidate()
    return
  }

  const { location } = router.state

  // Expirou: avisa e guarda onde o usuário estava. Saiu em outra aba: como o botão de sair,
  // login sem aviso e sem voltar para cá.
  const search: LoginSearch = motivo === 'expirada' ? { redirect: location.href, sessao: 'expirada' } : {}
  await router.navigate({ to: '/login', search })
  queryClient.clear()
}
