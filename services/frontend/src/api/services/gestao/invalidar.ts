import type { QueryClient } from '@tanstack/react-query'

/**
 * Qualquer escrita na gestão mexe em mais de uma tela (contagens de participantes, vínculos
 * de pessoas com projetos, a visão geral), então as mutations invalidam o domínio inteiro.
 */
export function invalidarGestao(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: ['gestao'] })
}
