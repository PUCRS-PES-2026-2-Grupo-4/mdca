import { describe, expect, it } from 'vitest'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { obterResumoFinanceiro, resumoFinanceiroQueryOptions } from './obter-resumo.ts'

describe('obterResumoFinanceiro', () => {
  it('converte a resposta do contrato para o tipo da tela', async () => {
    const resumo = await obterResumoFinanceiro('2026-08')

    expect(resumo.mes).toBe('2026-08')
    expect(resumo.resultado).toEqual({
      entradas: 91200,
      saidas: 45890,
      saldo: 45310,
      aReceber: 8000,
      aPagar: 42600,
      saldoProjetado30d: -19480,
    })
    expect(resumo.recorrentesAtivos).toBe(7)
    expect(resumo.ultimos[0]).toMatchObject({ id: 91, descricao: 'Contrato Dev — Sprint 14', valor: 28500, projetoId: 3 })
    expect(resumo.proximosVencimentos).toHaveLength(3)
    expect(resumo.orcamentos[2]).toEqual({ projetoId: 3, projeto: 'Inclusão Digital', total: 40000, gasto: 28500, pct: 71.3 })
    expect(resumo.gastosPorCategoria[0]).toEqual({ categoriaId: 6, categoria: 'Pessoal', valor: 28500, pct: 62.1 })
    expect(resumo.porProjeto[0]).toEqual({
      projetoId: 5,
      projeto: 'Geral',
      receitas: 1200,
      despesas: 17390,
      saldo: -16190,
      aReceber: 0,
      aPagar: 32000,
    })
    expect(resumo.totalPorProjeto).toEqual({ receitas: 91200, despesas: 45890, saldo: 45310, aReceber: 8000, aPagar: 42600 })
  })

  it('propaga o erro do servidor como ApiError', async () => {
    armarFalha({ metodo: 'GET', caminho: '/pages/visao-geral', status: 500, mensagem: 'fora do ar', vezes: 1 })

    await expect(obterResumoFinanceiro('2026-08')).rejects.toMatchObject({ status: 500 })
    await expect(obterResumoFinanceiro('2026-08')).resolves.toBeDefined()
  })

  it('a chave da query fica sob "financeiro", que as mutations invalidam', () => {
    expect(resumoFinanceiroQueryOptions('2026-08').queryKey).toEqual(['financeiro', 'visao-geral', '2026-08'])
  })
})
