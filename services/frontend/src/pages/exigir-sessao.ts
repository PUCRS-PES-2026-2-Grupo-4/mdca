import type { QueryClient } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'
import { ApiError } from '../api/client/index.ts'
import { temSessao } from '../api/client/sessao.ts'
import { modulosPermitidos } from '../api/services/auth/modulos.ts'
import { usuarioQueryOptions } from '../api/services/auth/obter-usuario.ts'
import type { Modulo, Papel, Usuario } from '../api/services/auth/types.ts'

export const INICIO_DO_MODULO = {
  financeiro: '/financeiro/visao-geral',
  gestao: '/gestao/visao-geral',
} as const satisfies Record<Modulo, string>

/** Telas que não dependem de sessão: a sessão velha cair enquanto se está nelas não muda nada. */
const TELAS_PUBLICAS = ['/login', '/recuperar-senha']

/** `pathname` é de uma tela pública (com ou sem `/` no fim). Nelas, a sessão cair não leva ao login. */
export function ehTelaPublica(pathname: string): boolean {
  const caminho = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname

  return TELAS_PUBLICAS.includes(caminho)
}

type Contexto = {
  context: { queryClient: QueryClient }
  location: { href: string }
}

/**
 * Dono da sessão, pelo cache do React Query. Sem sessão, ou com uma que nem a renovação
 * do token salvou (401), lança o redirecionamento para o login, que volta para a URL pedida.
 */
async function usuarioOuLogin({ context, location }: Contexto): Promise<Usuario> {
  const irParaLogin = () => redirect({ to: '/login', search: { redirect: location.href } })

  if (!temSessao()) throw irParaLogin()

  try {
    return await context.queryClient.ensureQueryData(usuarioQueryOptions())
  } catch (erro) {
    if (erro instanceof ApiError && erro.status === 401) throw irParaLogin()
    throw erro
  }
}

/** Quem não pode ficar onde está vai para o início do seu primeiro módulo; sem nenhum, para o login. */
function paraOndePode(usuario: Usuario, { location }: Contexto) {
  const [modulo] = modulosPermitidos(usuario.papeis)

  return modulo
    ? redirect({ to: INICIO_DO_MODULO[modulo] })
    : redirect({ to: '/login', search: { redirect: location.href } })
}

/**
 * `beforeLoad` das rotas de layout dos módulos: só entra quem tem sessão aberta e
 * papel para o módulo. Sem sessão vai para o login, que devolve para a URL pedida.
 */
export function exigirSessao(modulo: Modulo) {
  return async (contexto: Contexto): Promise<void> => {
    const usuario = await usuarioOuLogin(contexto)
    if (modulosPermitidos(usuario.papeis).includes(modulo)) return

    throw paraOndePode(usuario, contexto)
  }
}

/**
 * `beforeLoad` de uma tela restrita a um papel (ex.: `admin`), dentro de um módulo.
 * Sem sessão vai para o login; sem o papel, para o início do seu módulo.
 */
export function exigirPapel(papel: Papel) {
  return async (contexto: Contexto): Promise<void> => {
    const usuario = await usuarioOuLogin(contexto)
    if (usuario.papeis.includes(papel)) return

    throw paraOndePode(usuario, contexto)
  }
}

/**
 * `beforeLoad` das telas públicas de entrada (login, recuperação de senha): quem já está
 * logado não as vê, vai para o seu módulo. Sessão que o servidor não aceita deixa ficar.
 */
export async function sairSeLogado({ context }: Pick<Contexto, 'context'>): Promise<void> {
  if (!temSessao()) return

  const usuario = await context.queryClient.ensureQueryData(usuarioQueryOptions()).catch(() => null)
  const [modulo] = modulosPermitidos(usuario?.papeis ?? [])
  if (modulo) throw redirect({ to: INICIO_DO_MODULO[modulo] })
}
