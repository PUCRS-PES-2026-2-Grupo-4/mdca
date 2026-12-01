import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../client/index.ts'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { paraTransactionInput } from './adaptar-lancamento.ts'
import { atualizarLancamento } from './atualizar-lancamento.ts'
import { cancelarLancamento } from './cancelar-lancamento.ts'
import { criarLancamento } from './criar-lancamento.ts'
import { excluirLancamento } from './excluir-lancamento.ts'
import { listarLancamentos } from './listar-lancamentos.ts'
import { reativarLancamento } from './reativar-lancamento.ts'
import type { NovoLancamento } from './types.ts'

const NOVO: NovoLancamento = {
  descricao: 'Rifa beneficente',
  tipo: 'entrada',
  status: 'pago',
  valor: 1000,
  data: '2026-08-25',
  categoriaId: 5,
  projetoId: 5,
  contaId: 4,
  recorrente: false,
}

const agosto = () => listarLancamentos({ mes: '2026-08' })

describe('services de escrita de lançamentos', () => {
  it('paraTransactionInput converte o formulário para o contrato', () => {
    expect(paraTransactionInput({ ...NOVO, valor: 1234.5, parceiroId: 2 })).toEqual({
      type: 'entrada',
      description: 'Rifa beneficente',
      amount: '1234.50',
      date: '2026-08-25',
      categoryId: 5,
      projectId: 5,
      accountId: 4,
      status: 'pago',
      partnerId: 2,
      recurrence: null,
    })
    expect(
      paraTransactionInput({
        ...NOVO,
        recorrente: true,
        frequencia: 'quinzenal',
        fimRecorrencia: { modo: 'data', valor: '2026-12-31' },
      }).recurrence,
    ).toEqual({ frequency: 'quinzenal', end: { mode: 'data', value: '2026-12-31' } })
    // A frequência fica no estado do formulário mesmo com a recorrência desligada: não pode vazar.
    expect(paraTransactionInput({ ...NOVO, recorrente: false, frequencia: 'mensal' }).recurrence).toBeNull()
    expect(paraTransactionInput(NOVO).partnerId).toBeNull()
  })

  it('cria e devolve o lançamento com os nomes resolvidos pelo backend', async () => {
    const criado = await criarLancamento({ ...NOVO, parceiroId: 5 })

    expect(criado).toMatchObject({
      id: 93,
      valor: 1000,
      categoria: 'Eventos',
      projeto: 'Geral',
      conta: 'Caixa físico',
      parceiro: 'Maria Oliveira (PF)',
      anexos: [],
    })
    expect((await agosto()).metricas).toMatchObject({ entradas: 92200, saldo: 46310 })
  })

  it('edita', async () => {
    const editado = await atualizarLancamento(84, { ...NOVO, tipo: 'planejado', status: 'pendente', valor: 4000, categoriaId: 9, projetoId: 2, contaId: 5 })

    expect(editado).toMatchObject({ id: 84, valor: 4000, projeto: 'Futsal Comunitário' })
    expect((await agosto()).metricas.pendentes).toBe(51400)
  })

  it('cancela com motivo e reativa', async () => {
    const cancelado = await cancelarLancamento(91, 'duplicidade')
    expect(cancelado).toMatchObject({ status: 'cancelado', motivo: 'duplicidade' })

    const reativado = await reativarLancamento(91)
    expect(reativado.status).toBe('pendente')
    expect(reativado).not.toHaveProperty('motivo')
  })

  it('exclui mandando o motivo', async () => {
    await expect(excluirLancamento(86, 'lançado em duplicidade')).resolves.toBeUndefined()

    expect((await agosto()).total).toBe(14)
  })

  it('repassa a recusa do backend com status e mensagem', async () => {
    await expect(criarLancamento({ ...NOVO, categoriaId: 99 })).rejects.toMatchObject({
      status: 422,
      message: 'Categoria 99 não existe.',
    })
    await expect(excluirLancamento(86, '  ')).rejects.toMatchObject({ status: 400 })
    await expect(reativarLancamento(91)).rejects.toMatchObject({ status: 409 })

    armarFalha({ metodo: 'PUT', caminho: '/transactions/:id', status: 500 })
    await expect(atualizarLancamento(84, NOVO)).rejects.toBeInstanceOf(ApiError)
  })
})
