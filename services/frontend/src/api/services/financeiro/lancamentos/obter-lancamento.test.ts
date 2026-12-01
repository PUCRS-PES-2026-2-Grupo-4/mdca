import { describe, expect, it } from 'vitest'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { obterLancamento } from './obter-lancamento.ts'

describe('detalhe de lançamento (GET /transactions/{id})', () => {
  it('devolve o lançamento completo no tipo das telas, com os anexos', async () => {
    await expect(obterLancamento(91)).resolves.toMatchObject({
      id: 91,
      descricao: 'Contrato Dev — Sprint 14',
      categoria: 'Pessoal',
      anexos: [{ id: 1, nome: 'NF-2891.pdf', url: expect.stringMatching(/^blob:/) }],
    })
  })

  it('repassa o 404 de um lançamento que não existe', async () => {
    await expect(obterLancamento(999)).rejects.toMatchObject({ status: 404, message: 'Lançamento não encontrado.' })
  })

  it('repassa a falha do servidor', async () => {
    armarFalha({ metodo: 'GET', caminho: '/transactions/:id', status: 500 })

    await expect(obterLancamento(91)).rejects.toMatchObject({ status: 500 })
  })
})
