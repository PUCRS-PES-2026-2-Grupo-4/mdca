import { describe, expect, it } from 'vitest'
import { armarFalha, consumirFalha, lerFalha, limparFalhas } from './falhas.ts'

describe('falhas forçadas do mock server', () => {
  it('casa método e caminho, e vale até limpar', () => {
    armarFalha({ metodo: 'get', caminho: '/transactions/search', status: 500 })

    expect(consumirFalha('GET', '/transactions/search')?.status).toBe(500)
    expect(consumirFalha('GET', '/transactions/search')?.status).toBe(500)
    expect(consumirFalha('POST', '/transactions/search')).toBeUndefined()
    expect(consumirFalha('GET', '/transactions')).toBeUndefined()

    limparFalhas()
    expect(consumirFalha('GET', '/transactions/search')).toBeUndefined()
  })

  it('aceita parâmetro de rota, curinga de segmento e qualquer método', () => {
    armarFalha({ metodo: '*', caminho: '/transactions/:id/attachments/*', status: 404 })

    expect(consumirFalha('DELETE', '/transactions/91/attachments/7')?.status).toBe(404)
    expect(consumirFalha('DELETE', '/transactions/91/attachments')).toBeUndefined()
  })

  it('com `vezes`, falha só essa quantidade', () => {
    armarFalha({ metodo: 'POST', caminho: '/transactions', status: 400, mensagem: 'valor inválido', vezes: 1 })

    expect(consumirFalha('POST', '/transactions')?.mensagem).toBe('valor inválido')
    expect(consumirFalha('POST', '/transactions')).toBeUndefined()
  })

  it('lê o formato do parâmetro ?__falha= da URL', () => {
    expect(lerFalha('GET /today 500')).toEqual({ metodo: 'GET', caminho: '/today', status: 500 })
    expect(lerFalha('GET today 500')).toBeUndefined()
    expect(lerFalha('GET /today')).toBeUndefined()
  })
})
