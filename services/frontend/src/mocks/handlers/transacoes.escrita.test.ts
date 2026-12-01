import { describe, expect, it } from 'vitest'
import { db } from '../db.ts'

const BASE = 'http://localhost/api/financeiro'

const ENTRADA = {
  type: 'entrada',
  description: 'Rifa beneficente',
  amount: '1000.00',
  date: '2026-08-25',
  categoryId: 5,
  projectId: 5,
  accountId: 4,
  status: 'pago',
}

async function chamar(metodo: string, caminho: string, corpo?: unknown) {
  const resposta = await fetch(`${BASE}${caminho}`, {
    method: metodo,
    headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  const texto = await resposta.text()

  return { status: resposta.status, corpo: texto ? JSON.parse(texto) : undefined }
}

const metricasDeAgosto = async () => (await chamar('GET', '/transactions/search?month=2026-08')).corpo.metrics

describe('mock server: escrita de lançamentos (contrato 2.1)', () => {
  describe('POST /transactions', () => {
    it('cria e responde 201 com o TransactionDetail', async () => {
      const { status, corpo } = await chamar('POST', '/transactions', {
        ...ENTRADA,
        partnerId: 5,
        notes: 'sorteio de agosto',
        recurrence: { frequency: 'mensal', end: { mode: 'ocorrencias', value: '6' } },
      })

      expect(status).toBe(201)
      expect(corpo).toEqual({
        id: 93,
        description: 'Rifa beneficente',
        type: 'entrada',
        status: 'pago',
        amount: '1000.00',
        date: '2026-08-25',
        categoryId: 5,
        categoryName: 'Eventos',
        projectId: 5,
        projectName: 'Geral',
        accountId: 4,
        accountName: 'Caixa físico',
        recurring: true,
        cancelReason: null,
        partnerId: 5,
        partnerName: 'Maria Oliveira (PF)',
        notes: 'sorteio de agosto',
        attachments: [],
        recurrence: { frequency: 'mensal', end: { mode: 'ocorrencias', value: '6' } },
      })
    })

    it('o lançamento novo entra na busca e nas métricas', async () => {
      await chamar('POST', '/transactions', ENTRADA)

      const { corpo } = await chamar('GET', '/transactions/search?month=2026-08')
      expect(corpo.count).toBe(16)
      expect(corpo.metrics).toMatchObject({ income: '92200.00', balance: '46310.00' })
      // 25/08 fica depois dos três pendentes com data futura (30, 28 e 26/08).
      expect(corpo.transactions[3]).toMatchObject({ id: 93, description: 'Rifa beneficente' })
    })

    it('tira os espaços da descrição e aceita valor sem centavos', async () => {
      const { corpo } = await chamar('POST', '/transactions', { ...ENTRADA, description: '  Rifa  ', amount: '250' })

      expect(corpo).toMatchObject({ description: 'Rifa', amount: '250.00', partnerId: null, recurrence: null, notes: '' })
    })

    // `description` é VARCHAR(200): o limite conta caracteres (code points), sem os espaços das pontas.
    it.each([
      ['200 caracteres', 'a'.repeat(200)],
      ['200 acentuados', 'ç'.repeat(200)],
      ['200 emojis (400 unidades UTF-16)', '😀'.repeat(200)],
      ['200 com espaços nas pontas', `  ${'ç'.repeat(200)}  `],
    ])('aceita descrição no limite: %s', async (_caso, description) => {
      const { status, corpo } = await chamar('POST', '/transactions', { ...ENTRADA, description })

      expect(status).toBe(201)
      expect(corpo.description).toBe(description.trim())
    })

    it.each([
      ['sem corpo', undefined, 'Corpo da requisição inválido.'],
      ['descrição em branco', { ...ENTRADA, description: '   ' }, 'description é obrigatória.'],
      ['descrição com 201 caracteres', { ...ENTRADA, description: 'ç'.repeat(201) }, 'description muito longa: máximo 200 caracteres.'],
      // O tamanho é conferido logo depois do "obrigatória" e antes do type, como no backend.
      ['descrição longa e tipo inválido', { ...ENTRADA, description: 'ç'.repeat(201), type: 'receita' }, 'description muito longa'],
      ['tipo desconhecido', { ...ENTRADA, type: 'receita' }, 'type inválido'],
      ['valor zero', { ...ENTRADA, amount: '0.00' }, 'amount inválido'],
      ['valor com vírgula', { ...ENTRADA, amount: '1.000,00' }, 'amount inválido'],
      ['valor como número', { ...ENTRADA, amount: 1000 }, 'amount inválido'],
      ['data em outro formato', { ...ENTRADA, date: '25/08/2026' }, 'date inválida'],
      ['data que não existe', { ...ENTRADA, date: '2026-13-40' }, 'date inválida'],
      ['status desconhecido', { ...ENTRADA, status: 'aberto' }, 'status inválido'],
      ['criar já cancelado', { ...ENTRADA, status: 'cancelado' }, 'use POST /transactions/{id}/cancellation'],
      ['sem categoria', { ...ENTRADA, categoryId: undefined }, 'categoryId é obrigatório.'],
      ['frequência inválida', { ...ENTRADA, recurrence: { frequency: 'diaria', end: { mode: 'nunca' } } }, 'recurrence.frequency inválida'],
      ['ocorrências sem número', { ...ENTRADA, recurrence: { frequency: 'mensal', end: { mode: 'ocorrencias' } } }, 'número de ocorrências'],
      ['fim em data inválida', { ...ENTRADA, recurrence: { frequency: 'mensal', end: { mode: 'data', value: 'amanhã' } } }, 'uma data yyyy-mm-dd'],
    ])('responde 400: %s', async (_caso, corpo, mensagem) => {
      const resposta = await chamar('POST', '/transactions', corpo)

      expect(resposta.status).toBe(400)
      expect(resposta.corpo.error).toContain(mensagem)
      expect(db.transacoes.listar()).toHaveLength(21)
    })

    it.each([
      [{ categoryId: 99 }, 'Categoria 99 não existe.'],
      [{ projectId: 99 }, 'Projeto 99 não existe.'],
      [{ accountId: 99 }, 'Conta 99 não existe.'],
      [{ partnerId: 99 }, 'Parceiro 99 não existe.'],
    ])('responde 422 para referência que não existe: %o', async (mudanca, mensagem) => {
      const resposta = await chamar('POST', '/transactions', { ...ENTRADA, ...mudanca })

      expect(resposta.status).toBe(422)
      expect(resposta.corpo).toEqual({ error: mensagem })
    })

    it('responde 422 quando a conta é de outro projeto', async () => {
      const resposta = await chamar('POST', '/transactions', { ...ENTRADA, accountId: 2 })

      expect(resposta.status).toBe(422)
      expect(resposta.corpo).toEqual({ error: 'Conta 2 não pertence ao projeto 5.' })
      expect(db.transacoes.listar()).toHaveLength(21)
    })
  })

  describe('PUT /transactions/{id}', () => {
    it('substitui os campos e responde 200 com o detalhe', async () => {
      const { status, corpo } = await chamar('PUT', '/transactions/84', {
        type: 'planejado',
        description: 'Uniformes — Futsal',
        amount: '4000.00',
        date: '2026-08-28',
        categoryId: 9,
        projectId: 2,
        accountId: 5,
        status: 'pendente',
      })

      expect(status).toBe(200)
      expect(corpo).toMatchObject({ id: 84, amount: '4000.00', projectName: 'Futsal Comunitário' })
      expect((await metricasDeAgosto()).payable).toBe('43400.00')
    })

    it('mantém os anexos e o id', async () => {
      const { corpo } = await chamar('PUT', '/transactions/91', { ...ENTRADA, type: 'saida', categoryId: 6 })

      expect(corpo.id).toBe(91)
      expect(corpo.attachments).toHaveLength(1)
    })

    it('responde 404, 409 para cancelado e 400 para corpo inválido', async () => {
      expect((await chamar('PUT', '/transactions/9999', ENTRADA)).status).toBe(404)

      const cancelado = await chamar('PUT', '/transactions/81', ENTRADA)
      expect(cancelado.status).toBe(409)
      expect(cancelado.corpo.error).toContain('Reative antes')

      expect((await chamar('PUT', '/transactions/84', { ...ENTRADA, amount: '-1' })).status).toBe(400)
    })

    it('recusa descrição com mais de 200 caracteres sem alterar o lançamento', async () => {
      const antes = db.transacoes.obter(84)?.description

      const longa = await chamar('PUT', '/transactions/84', { ...ENTRADA, description: 'ç'.repeat(201) })
      expect(longa.status).toBe(400)
      expect(longa.corpo).toEqual({ error: 'description muito longa: máximo 200 caracteres.' })
      expect(db.transacoes.obter(84)?.description).toBe(antes)

      const limite = await chamar('PUT', '/transactions/84', { ...ENTRADA, description: 'ç'.repeat(200) })
      expect(limite.status).toBe(200)
      expect(limite.corpo.description).toBe('ç'.repeat(200))
    })
  })

  describe('DELETE /transactions/{id}', () => {
    it('exclui com o motivo na query e responde 204', async () => {
      const { status, corpo } = await chamar('DELETE', '/transactions/86?reason=lan%C3%A7ado%20em%20duplicidade')

      expect(status).toBe(204)
      expect(corpo).toBeUndefined()
      expect(db.transacoes.obter(86)).toBeUndefined()
      expect(await metricasDeAgosto()).toMatchObject({ income: '83200.00' })
      // A exclusão não apaga: o lançamento e os anexos ficam guardados para restaurar.
      expect(db.transacoes.excluida(86)).toMatchObject({ description: 'Consultoria pedagógica' })
      expect(db.anexos.daTransacao(86)).toHaveLength(1)
    })

    it('sem motivo, responde 400 e não exclui', async () => {
      for (const caminho of ['/transactions/86', '/transactions/86?reason=', '/transactions/86?reason=%20%20']) {
        const { status, corpo } = await chamar('DELETE', caminho)
        expect(status).toBe(400)
        expect(corpo).toEqual({ error: 'Informe o motivo (reason).' })
      }
      expect(db.transacoes.obter(86)).toBeDefined()
    })

    it('responde 404 para lançamento que não existe', async () => {
      expect((await chamar('DELETE', '/transactions/9999?reason=teste')).status).toBe(404)
    })
  })

  describe('cancelar e reativar', () => {
    it('POST /cancellation cancela com o motivo e tira o lançamento das métricas', async () => {
      const { status, corpo } = await chamar('POST', '/transactions/91/cancellation', { reason: ' duplicidade ' })

      expect(status).toBe(200)
      expect(corpo).toMatchObject({ id: 91, status: 'cancelado', cancelReason: 'duplicidade' })
      expect(await metricasDeAgosto()).toMatchObject({ expenses: '17390.00', balance: '73810.00' })
    })

    it('POST /cancellation exige o motivo, e recusa repetir o cancelamento', async () => {
      expect((await chamar('POST', '/transactions/91/cancellation', {})).status).toBe(400)
      expect((await chamar('POST', '/transactions/91/cancellation', { reason: '  ' })).status).toBe(400)
      expect(db.transacoes.obter(91)?.status).toBe('pago')

      const repetido = await chamar('POST', '/transactions/81/cancellation', { reason: 'de novo' })
      expect(repetido.status).toBe(409)
      expect(repetido.corpo).toEqual({ error: 'Lançamento já está cancelado.' })

      expect((await chamar('POST', '/transactions/9999/cancellation', { reason: 'x' })).status).toBe(404)
    })

    it('DELETE /cancellation reativa como pendente e limpa o motivo', async () => {
      const { status, corpo } = await chamar('DELETE', '/transactions/81/cancellation')

      expect(status).toBe(200)
      expect(corpo).toMatchObject({ id: 81, status: 'pendente', cancelReason: null })
      expect((await metricasDeAgosto()).payable).toBe('45400.00')
    })

    it('DELETE /cancellation responde 409 se não está cancelado e 404 se não existe', async () => {
      const naoCancelado = await chamar('DELETE', '/transactions/91/cancellation')
      expect(naoCancelado.status).toBe(409)
      expect(naoCancelado.corpo).toEqual({ error: 'Lançamento não está cancelado.' })

      expect((await chamar('DELETE', '/transactions/9999/cancellation')).status).toBe(404)
    })
  })
})
