import { describe, expect, it } from 'vitest'
import { armarFalha } from '../falhas.ts'

const BASE = 'http://localhost/api/financeiro'

describe('mock server: rotas de base', () => {
  it('responde 501 no formato de erro do contrato para rota que ainda não existe', async () => {
    const resposta = await fetch(`${BASE}/rota-que-nao-existe?x=1`)

    expect(resposta.status).toBe(501)
    expect(await resposta.json()).toEqual({
      error: 'Rota não implementada no mock: GET /rota-que-nao-existe',
    })
  })

  it('responde com a falha armada antes de qualquer rota', async () => {
    armarFalha({ metodo: 'POST', caminho: '/transactions', status: 422, mensagem: 'categoria inválida' })

    const resposta = await fetch(`${BASE}/transactions`, { method: 'POST', body: '{}' })

    expect(resposta.status).toBe(422)
    expect(await resposta.json()).toEqual({ error: 'categoria inválida' })
  })

  it('com status 0, simula a rede fora do ar', async () => {
    armarFalha({ metodo: 'GET', caminho: '/transactions/search', status: 0 })

    await expect(fetch(`${BASE}/transactions/search`)).rejects.toThrow()
  })

  it('usa uma mensagem padrão quando a falha não traz uma', async () => {
    armarFalha({ metodo: 'GET', caminho: '/transactions/:id', status: 500 })

    const resposta = await fetch(`${BASE}/transactions/91`)

    expect(resposta.status).toBe(500)
    expect(await resposta.json()).toEqual({ error: 'Falha simulada pelo mock.' })
  })
})
