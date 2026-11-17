import { describe, expect, it } from 'vitest'
import { paraBudgetInput } from './adaptar-orcamento.ts'
import { atualizarOrcamento } from './atualizar-orcamento.ts'
import { criarOrcamento } from './criar-orcamento.ts'
import { listarOrcamentos, orcamentosQueryOptions } from './listar-orcamentos.ts'
import { removerOrcamento } from './remover-orcamento.ts'

describe('services de orçamento', () => {
  it('lista convertendo o card do contrato para o tipo da tela', async () => {
    const { mes, orcamentos } = await listarOrcamentos()

    expect(mes).toBe('2026-08')
    expect(orcamentos).toHaveLength(4)
    expect(orcamentos[2]).toEqual({
      id: 3,
      projetoId: 3,
      projeto: 'Inclusão Digital',
      valorTotal: 40000,
      periodo: 'Mensal',
      realizado: 28500,
      planejado: 0,
      disponivel: 11500,
      receitas: 0,
      despesas: 28500,
      saldo: -28500,
      acimaDoLimite: false,
    })
  })

  it('manda o mês de referência quando a tela pede', async () => {
    const { mes, orcamentos } = await listarOrcamentos({ mes: '2026-07' })

    expect(mes).toBe('2026-07')
    expect(orcamentos[2].realizado).toBe(0)
  })

  it('o BudgetInput leva o valor como string decimal', () => {
    expect(paraBudgetInput({ projetoId: 3, valorTotal: 40000, periodo: 'Mensal' })).toEqual({
      projectId: 3,
      amount: '40000.00',
      period: 'Mensal',
    })
  })

  it('cria, edita e remove', async () => {
    const criado = await criarOrcamento({ projetoId: 1, valorTotal: 120000, periodo: 'Anual' })
    expect(criado).toMatchObject({ id: 5, projeto: 'Reforço Escolar', periodo: 'Anual', valorTotal: 120000, receitas: 73000 })

    const editado = await atualizarOrcamento(3, { projetoId: 3, valorTotal: 20000, periodo: 'Mensal' })
    expect(editado).toMatchObject({ valorTotal: 20000, disponivel: -8500, acimaDoLimite: true })

    await removerOrcamento(4)
    expect((await listarOrcamentos()).orcamentos.map((orcamento) => orcamento.id)).toEqual([1, 2, 3, 5])
  })

  it('o conflito chega com a mensagem do backend', async () => {
    await expect(criarOrcamento({ projetoId: 1, valorTotal: 1000, periodo: 'Mensal' })).rejects.toMatchObject({
      status: 409,
      message: 'Reforço Escolar já tem um orçamento mensal.',
    })
  })

  it('a chave da query fica sob "financeiro"', () => {
    expect(orcamentosQueryOptions().queryKey).toEqual(['financeiro', 'orcamentos', {}])
  })
})
