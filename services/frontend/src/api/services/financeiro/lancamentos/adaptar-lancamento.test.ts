import { describe, expect, it } from 'vitest'
import type { TransactionDetailDto, TransactionSummaryDto } from '../contrato.ts'
import { paraLancamento, paraLancamentoResumido } from './adaptar-lancamento.ts'

/** O exemplo de `TransactionSummary` de docs/api/financeiro-rotas.md. */
const RESUMO: TransactionSummaryDto = {
  id: 91,
  description: 'Contrato Dev — Sprint 14',
  type: 'saida',
  status: 'pago',
  amount: '28500.00',
  date: '2026-08-22',
  categoryId: 3,
  categoryName: 'Pessoal',
  projectId: 3,
  projectName: 'Inclusão Digital',
  accountId: 1,
  accountName: 'Conta Corrente — Banco do Brasil',
  recurring: false,
  cancelReason: null,
}

describe('adaptador de lançamento', () => {
  it('converte o TransactionSummary do contrato', () => {
    expect(paraLancamentoResumido(RESUMO)).toEqual({
      id: 91,
      descricao: 'Contrato Dev — Sprint 14',
      tipo: 'saida',
      status: 'pago',
      valor: 28500,
      data: '2026-08-22',
      categoriaId: 3,
      categoria: 'Pessoal',
      projetoId: 3,
      projeto: 'Inclusão Digital',
      contaId: 1,
      conta: 'Conta Corrente — Banco do Brasil',
      recorrente: false,
    })
  })

  it('leva o motivo do cancelamento e tolera data em RFC 3339', () => {
    const cancelado = paraLancamentoResumido({
      ...RESUMO,
      status: 'cancelado',
      cancelReason: 'duplicidade',
      date: '2026-08-22T00:00:00Z',
    })

    expect(cancelado).toMatchObject({ status: 'cancelado', motivo: 'duplicidade', data: '2026-08-22' })
  })

  it('converte o TransactionDetail com parceiro, anexos e recorrência', () => {
    const detalhe: TransactionDetailDto = {
      ...RESUMO,
      recurring: true,
      partnerId: 1,
      partnerName: 'Parceiro A',
      notes: 'Referente ao sprint 14',
      attachments: [{ id: 7, name: 'NF-2891.pdf', url: '/arquivos/7' }],
      recurrence: { frequency: 'mensal', end: { mode: 'ocorrencias', value: '12' } },
    }

    expect(paraLancamento(detalhe)).toMatchObject({
      id: 91,
      valor: 28500,
      recorrente: true,
      parceiroId: 1,
      parceiro: 'Parceiro A',
      observacoes: 'Referente ao sprint 14',
      anexos: [{ id: 7, nome: 'NF-2891.pdf', url: '/arquivos/7' }],
      frequencia: 'mensal',
      fimRecorrencia: { modo: 'ocorrencias', valor: '12' },
    })
  })

  it('deixa de fora o que o lançamento não tem', () => {
    const simples = paraLancamento({
      ...RESUMO,
      partnerId: null,
      partnerName: null,
      notes: '',
      attachments: [],
      recurrence: null,
    })

    expect(simples.anexos).toEqual([])
    expect(simples).not.toHaveProperty('parceiroId')
    expect(simples).not.toHaveProperty('observacoes')
    expect(simples).not.toHaveProperty('frequencia')
    expect(simples).not.toHaveProperty('motivo')
  })
})
