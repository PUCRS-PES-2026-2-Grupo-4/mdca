import type { QueryClient } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'
import { ApiError } from '../api/client/index.ts'
import { temSessao } from '../api/client/sessao.ts'
import { modulosPermitidos } from '../api/services/auth/modulos.ts'
import { usuarioQueryOptions } from '../api/services/auth/obter-usuario.ts'
import type { Modulo } from '../api/services/auth/types.ts'

export const INICIO_DO_MODULO = {
  financeiro: '/financeiro/visao-geral',
  gestao: '/gestao/visao-geral',
} as const satisfies Record<Modulo, string>

type Contexto = {
  context: { queryClient: QueryClient }
  location: { href: string }
}

/**
 * `beforeLoad` das rotas de layout dos módulos: só entra quem tem sessão aberta e
 * papel para o módulo. Sem sessão vai para o login, que devolve para a URL pedida.
 */
export function exigirSessao(modulo: Modulo) {
  return async ({ context, location }: Contexto): Promise<void> => {
    const irParaLogin = () => redirect({ to: '/login', search: { redirect: location.href } })

    if (!temSessao()) throw irParaLogin()

    let permitidos: Modulo[]
    try {
      const usuario = await context.queryClient.ensureQueryData(usuarioQueryOptions())
      permitidos = modulosPermitidos(usuario.papeis)
    } catch (erro) {
      // 401 aqui quer dizer que nem a renovação do token salvou a sessão.
      if (erro instanceof ApiError && erro.status === 401) throw irParaLogin()
      throw erro
    }

    if (permitidos.includes(modulo)) return

    const [outro] = permitidos
    throw outro ? redirect({ to: INICIO_DO_MODULO[outro] }) : irParaLogin()
  }
}
