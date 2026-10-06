import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { modulosPermitidos } from '../api/services/auth/modulos.ts'
import { usuarioQueryOptions } from '../api/services/auth/obter-usuario.ts'
import { sair } from '../api/services/auth/sair.ts'

/** O que os layouts dos módulos precisam saber de quem está logado. */
export function useSessao() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  // A rota de layout já carregou o usuário (`exigirSessao`): aqui ele vem do cache.
  const { data: usuario } = useQuery(usuarioQueryOptions())

  async function encerrar() {
    await sair()
    await navigate({ to: '/login' })
    // Nada do usuário que saiu pode sobrar para o próximo que entrar.
    queryClient.clear()
  }

  return {
    usuario,
    podeTrocarDeModulo: modulosPermitidos(usuario?.papeis ?? []).length > 1,
    encerrar,
  }
}
