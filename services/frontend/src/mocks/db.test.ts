import { describe, expect, it } from 'vitest'
import { db, reiniciarDb } from './db.ts'

describe('banco do mock server', () => {
  it('sobe com a semente e as referências íntegras', () => {
    const transacoes = db.transacoes.listar()
    const ids = (linhas: { id: number }[]) => linhas.map((linha) => linha.id)

    expect(transacoes).toHaveLength(21)
    for (const transacao of transacoes) {
      expect(ids(db.categorias.listar())).toContain(transacao.categoryId)
      expect(ids(db.projetos.listar())).toContain(transacao.projectId)
      expect(db.contas.obter(transacao.accountId)?.projectId).toBe(transacao.projectId)
      if (transacao.partnerId !== null) expect(ids(db.parceiros.listar())).toContain(transacao.partnerId)
    }
    for (const anexo of db.anexos.listar()) expect(ids(transacoes)).toContain(anexo.transactionId)
    for (const orcamento of db.orcamentos.listar()) expect(ids(db.projetos.listar())).toContain(orcamento.projectId)
  })

  it('devolve cópias: mexer no retorno não mexe no banco', () => {
    db.transacoes.listar()[0].description = 'adulterado'
    db.transacoes.obter(91)!.recurrence = { frequency: 'semanal', end: { mode: 'nunca' } }

    expect(db.transacoes.obter(91)).toMatchObject({ description: 'Contrato Dev — Sprint 14', recurrence: null })
  })

  it('insere transações no início, a partir do id 93', () => {
    const dados = { ...db.transacoes.obter(91)!, description: 'Nova' }
    const criada = db.transacoes.inserir(dados)

    expect(criada.id).toBe(93)
    expect(db.transacoes.listar()[0].id).toBe(93)
    expect(db.transacoes.inserir(dados).id).toBe(94)
  })

  it('atualiza só os campos informados', () => {
    expect(db.transacoes.atualizar(91, { status: 'cancelado', cancelReason: 'duplicidade' })).toMatchObject({
      id: 91,
      status: 'cancelado',
      cancelReason: 'duplicidade',
      amountCents: 2_850_000,
    })
    expect(db.transacoes.atualizar(999, { status: 'pago' })).toBeUndefined()
  })

  it('remover a transação leva os anexos dela', () => {
    expect(db.anexos.daTransacao(91)).toHaveLength(1)

    expect(db.transacoes.remover(91)).toBe(true)
    expect(db.transacoes.remover(91)).toBe(false)
    expect(db.anexos.daTransacao(91)).toHaveLength(0)
    expect(db.anexos.listar()).toHaveLength(5)
  })

  it('reiniciarDb volta tudo para a semente, inclusive os ids', () => {
    db.transacoes.remover(91)
    db.orcamentos.inserir({ projectId: 5, amountCents: 100, period: 'Anual' })

    reiniciarDb()

    expect(db.transacoes.listar()).toHaveLength(21)
    expect(db.anexos.listar()).toHaveLength(6)
    expect(db.orcamentos.listar()).toHaveLength(4)
    expect(db.orcamentos.inserir({ projectId: 5, amountCents: 100, period: 'Anual' }).id).toBe(5)
  })
})
