import { describe, expect, it } from 'vitest'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { lancamentosQueryOptions, listarLancamentos } from './listar-lancamentos.ts'

describe('busca de lançamentos (GET /transactions/search)', () => {
  it('devolve os lançamentos do mês já no tipo das telas, com as métricas do backend', async () => {
    const busca = await listarLancamentos({ mes: '2026-08' })

    expect(busca.total).toBe(15)
    expect(busca.lancamentos).toHaveLength(15)
    expect(busca.metricas).toEqual({ entradas: 91200, saidas: 45890, saldo: 45310, aReceber: 8000, aPagar: 42600 })
    expect(busca.lancamentos[4]).toMatchObject({
      id: 91,
      descricao: 'Contrato Dev — Sprint 14',
      tipo: 'saida',
      status: 'pago',
      valor: 28500,
      data: '2026-08-22',
      categoriaId: 6,
      categoria: 'Pessoal',
      projetoId: 3,
      projeto: 'Inclusão Digital',
      contaId: 7,
      conta: 'Conta Corrente — Banrisul',
      anexos: [{ id: 1, nome: 'NF-2891.pdf', url: expect.stringMatching(/^blob:/) }],
      recorrente: false,
    })
  })

  it('manda os filtros como ids e as métricas acompanham o filtro', async () => {
    const infra = await listarLancamentos({ mes: '2026-08', categoriaIds: [7] })
    expect(infra.lancamentos.map((lancamento) => lancamento.descricao)).toEqual([
      'Licenças SaaS Ferramentas',
      'Servidores AWS — Agosto',
    ])
    expect(infra.metricas).toEqual({ entradas: 0, saidas: 14190, saldo: -14190, aReceber: 0, aPagar: 0 })

    const reforco = await listarLancamentos({ mes: '2026-08', projetoIds: [1] })
    expect(reforco.total).toBe(4)
    expect(reforco.metricas).toMatchObject({ entradas: 48000, aReceber: 0, aPagar: 5600 })
  })

  it('combina tipo, categorias e busca sem acento', async () => {
    const busca = await listarLancamentos({ mes: '2026-08', tipos: ['entrada'], categoriaIds: [1, 3], busca: ' doacao ' })

    expect(busca.lancamentos.map((lancamento) => lancamento.id)).toEqual([77, 90, 83])
  })

  it('sem mês, traz todos os meses', async () => {
    expect((await listarLancamentos()).total).toBe(21)
  })

  it('aceita um período por de/ate no lugar do mês', async () => {
    const agosto = await listarLancamentos({ de: '2026-08-01', ate: '2026-08-31' })
    expect(agosto.total).toBe(15)

    const recorte = await listarLancamentos({ de: '2026-08-15', ate: '2026-08-22' })
    expect(recorte.total).toBeLessThan(agosto.total)
    expect(recorte.lancamentos.every((lancamento) => lancamento.data >= '2026-08-15')).toBe(true)
    expect(recorte.lancamentos.every((lancamento) => lancamento.data <= '2026-08-22')).toBe(true)
  })

  it('repassa o erro da API e mantém a lista anterior enquanto a nova não chega', async () => {
    armarFalha({ metodo: 'GET', caminho: '/transactions/search', status: 500, mensagem: 'banco fora do ar' })

    await expect(listarLancamentos({ mes: '2026-08' })).rejects.toMatchObject({ status: 500, message: 'banco fora do ar' })
    expect(lancamentosQueryOptions({ mes: '2026-08' }).queryKey).toEqual(['financeiro', 'lancamentos', { mes: '2026-08' }])
    expect(lancamentosQueryOptions().placeholderData).toBeTypeOf('function')
  })
})
