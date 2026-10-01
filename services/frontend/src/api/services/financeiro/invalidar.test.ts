import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { invalidarFinanceiro } from './invalidar.ts'

describe('invalidarFinanceiro', () => {
  it('invalida o financeiro inteiro, menos as referências, e não toca em outros domínios', async () => {
    const queryClient = new QueryClient()
    const chaves = [
      ['financeiro', 'lancamentos', { mes: '2026-08' }],
      ['financeiro', 'lancamentos', 'resumo', '2026-08'],
      ['financeiro', 'orcamentos'],
      ['financeiro', 'referencias', 'categorias'],
      ['gestao', 'projetos'],
    ]
    for (const chave of chaves) queryClient.setQueryData(chave, 'dado')

    await invalidarFinanceiro(queryClient)

    const invalidadas = chaves.filter((chave) => queryClient.getQueryState(chave)?.isInvalidated)
    expect(invalidadas).toEqual(chaves.slice(0, 3))
  })
})
