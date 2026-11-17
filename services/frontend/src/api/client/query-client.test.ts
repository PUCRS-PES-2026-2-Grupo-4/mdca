import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './index.ts'
import { queryClient } from './query-client.ts'

describe('política de novas tentativas das queries', () => {
  const tentar = queryClient.getDefaultOptions().queries?.retry as (falhas: number, erro: unknown) => boolean

  it('não repete o que o servidor respondeu com erro', () => {
    for (const status of [400, 404, 409, 422, 500, 501]) {
      expect(tentar(0, new ApiError(status, 'erro'))).toBe(false)
    }
  })

  it('tenta de novo duas vezes quando a requisição nem chegou', () => {
    const semConexao = new ApiError(0, 'sem conexão')

    expect(tentar(0, semConexao)).toBe(true)
    expect(tentar(1, semConexao)).toBe(true)
    expect(tentar(2, semConexao)).toBe(false)
  })
})

describe('cache das queries', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  const novoClient = () => new QueryClient({ defaultOptions: queryClient.getDefaultOptions() })

  it('reaproveita a resposta por 5 minutos e só então pergunta de novo', async () => {
    vi.useFakeTimers()
    const client = novoClient()
    let chamadas = 0
    const opcoes = { queryKey: ['teste'], queryFn: async () => ++chamadas }

    await client.fetchQuery(opcoes)
    vi.advanceTimersByTime(4 * 60 * 1000)
    expect(await client.fetchQuery(opcoes)).toBe(1)

    vi.advanceTimersByTime(60 * 1000)
    expect(await client.fetchQuery(opcoes)).toBe(2)
  })

  it('guarda o que nenhuma tela usa por 30 minutos e não recarrega ao voltar para a aba', () => {
    const padrao = queryClient.getDefaultOptions().queries

    expect(padrao?.gcTime).toBe(30 * 60 * 1000)
    expect(padrao?.refetchOnWindowFocus).toBe(false)
  })
})
