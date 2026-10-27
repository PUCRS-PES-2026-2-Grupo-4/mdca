import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { invalidarFinanceiro, invalidarLancamentos, invalidarOrcamentos } from './invalidar.ts'

const CHAVES = [
  ['financeiro', 'lancamentos', { mes: '2026-08' }],
  ['financeiro', 'visao-geral', '2026-08'],
  ['financeiro', 'pendencias', {}],
  ['financeiro', 'orcamentos', {}],
  ['financeiro', 'referencias', 'categorias'],
  ['gestao', 'projetos'],
]

async function invalidadasPor(invalidar: (queryClient: QueryClient) => Promise<void>) {
  const queryClient = new QueryClient()
  for (const chave of CHAVES) queryClient.setQueryData(chave, 'dado')

  await invalidar(queryClient)

  return CHAVES.filter((chave) => queryClient.getQueryState(chave)?.isInvalidated).map((chave) => chave[1])
}

describe('invalidações mais estreitas', () => {
  it('orçamento recarrega só a tela de orçamento e a visão geral', async () => {
    expect(await invalidadasPor(invalidarOrcamentos)).toEqual(['visao-geral', 'orcamentos'])
  })

  it('anexo recarrega só os lançamentos', async () => {
    expect(await invalidadasPor(invalidarLancamentos)).toEqual(['lancamentos'])
  })
})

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
