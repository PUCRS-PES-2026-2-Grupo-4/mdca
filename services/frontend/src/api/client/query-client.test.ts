import { describe, expect, it } from 'vitest'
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
