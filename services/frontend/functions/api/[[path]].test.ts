import { describe, expect, it } from 'vitest'
import { reescreverRota } from './[[path]].ts'

describe('reescreverRota', () => {
  it('financeiro vai para /api/v1 do financial-service', () => {
    expect(reescreverRota('/api/financeiro/transactions', '')).toEqual({
      variavel: 'FINANCEIRO_API_URL',
      caminho: '/api/v1/transactions',
    })
  })

  it('auth vai para /api/v1 do auth-service', () => {
    expect(reescreverRota('/api/auth/login', '')).toEqual({
      variavel: 'AUTH_API_URL',
      caminho: '/api/v1/login',
    })
  })

  it('gestao vai para a raiz do management-service', () => {
    expect(reescreverRota('/api/gestao/projetos/1', '')).toEqual({
      variavel: 'GESTAO_API_URL',
      caminho: '/projetos/1',
    })
    expect(reescreverRota('/api/gestao', '')?.caminho).toBe('/')
  })

  it('preserva a query string', () => {
    expect(reescreverRota('/api/financeiro/transactions', '?page=2&q=a%20b')?.caminho).toBe(
      '/api/v1/transactions?page=2&q=a%20b',
    )
  })

  it('prefixo desconhecido não tem rota', () => {
    expect(reescreverRota('/api/outro/x', '')).toBeNull()
    expect(reescreverRota('/api/financeirox/x', '')).toBeNull()
    expect(reescreverRota('/api/constructor/x', '')).toBeNull()
    expect(reescreverRota('/api', '')).toBeNull()
  })
})
