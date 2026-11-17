import { describe, expect, it } from 'vitest'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { buscarPendencias } from './buscar-pendencias.ts'
import { registrarPagamento } from './registrar-pagamento.ts'

describe('registrarPagamento', () => {
  it('devolve o lançamento criado e a pendência consumida', async () => {
    const { lancamento, pendencia } = await registrarPagamento(78)

    expect(lancamento).toMatchObject({
      descricao: 'Oficina de teatro — Materiais',
      tipo: 'saida',
      status: 'pago',
      valor: 1800,
      data: '2026-08-25',
    })
    expect(pendencia).toBeNull()
    expect((await buscarPendencias({ periodo: '30d' })).total).toBe(6)
  })

  it('recorrente: a pendência volta com a próxima data', async () => {
    const { lancamento, pendencia } = await registrarPagamento(79, '2026-08-20')

    expect(lancamento).toMatchObject({ status: 'pago', data: '2026-08-20' })
    expect(pendencia).toMatchObject({ id: 79, status: 'pendente', data: '2026-09-05' })
  })

  it('propaga o conflito e a falha do servidor', async () => {
    await expect(registrarPagamento(91)).rejects.toMatchObject({ status: 409 })

    armarFalha({ metodo: 'POST', caminho: '/transactions/78/payment', status: 500, vezes: 1 })
    await expect(registrarPagamento(78)).rejects.toMatchObject({ status: 500 })
  })
})
