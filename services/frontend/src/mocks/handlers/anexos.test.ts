import { describe, expect, it } from 'vitest'
import { db } from '../db.ts'

const BASE = 'http://localhost/api/financeiro'

function formularioCom(arquivo?: File): FormData {
  const formulario = new FormData()
  if (arquivo) formulario.append('file', arquivo)

  return formulario
}

const pdf = (nome = 'nota.pdf') => new File(['%PDF-1.4 conteúdo'], nome, { type: 'application/pdf' })

async function anexar(transactionId: number, formulario: FormData) {
  const resposta = await fetch(`${BASE}/transactions/${transactionId}/attachments`, { method: 'POST', body: formulario })

  return { status: resposta.status, corpo: await resposta.json() }
}

describe('mock server: anexos (contrato 2.1)', () => {
  it('POST guarda o arquivo e devolve 201 com id, name e url', async () => {
    const { status, corpo } = await anexar(87, formularioCom(pdf()))

    expect(status).toBe(201)
    expect(corpo).toEqual({ id: 7, name: 'nota.pdf', url: expect.stringMatching(/^blob:/) })
    expect(db.anexos.daTransacao(87)).toHaveLength(1)

    const conteudo = await (await fetch(corpo.url)).text()
    expect(conteudo).toBe('%PDF-1.4 conteúdo')
  })

  it('o anexo novo aparece no lançamento da busca', async () => {
    await anexar(87, formularioCom(pdf('recibo.pdf')))

    const busca = await (await fetch(`${BASE}/transactions/search?month=2026-08`)).json()
    const lancamento = busca.transactions.find((transacao: { id: number }) => transacao.id === 87)
    expect(lancamento.attachments).toEqual([{ id: 7, name: 'recibo.pdf', url: expect.stringMatching(/^blob:/) }])
  })

  it('aceita PNG e JPG', async () => {
    expect((await anexar(87, formularioCom(new File(['x'], 'foto.png', { type: 'image/png' })))).status).toBe(201)
    expect((await anexar(87, formularioCom(new File(['x'], 'foto.jpg', { type: 'image/jpeg' })))).status).toBe(201)
  })

  it.each([
    ['sem o campo file', formularioCom(), 'Envie o arquivo no campo "file".'],
    ['tipo não aceito', formularioCom(new File(['a,b'], 'planilha.csv', { type: 'text/csv' })), 'Tipo de arquivo não aceito. Envie PDF, PNG ou JPG.'],
    ['maior que 5 MB', formularioCom(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.pdf', { type: 'application/pdf' })), 'Arquivo maior que 5 MB.'],
  ])('POST responde 400: %s', async (_caso, formulario, mensagem) => {
    const { status, corpo } = await anexar(87, formulario)

    expect(status).toBe(400)
    expect(corpo).toEqual({ error: mensagem })
    expect(db.anexos.daTransacao(87)).toHaveLength(0)
  })

  it('POST responde 404 para lançamento que não existe', async () => {
    const { status, corpo } = await anexar(9999, formularioCom(pdf()))

    expect(status).toBe(404)
    expect(corpo).toEqual({ error: 'Lançamento não encontrado.' })
  })

  it('DELETE remove o anexo e responde 204', async () => {
    const resposta = await fetch(`${BASE}/transactions/91/attachments/1`, { method: 'DELETE' })

    expect(resposta.status).toBe(204)
    expect(db.anexos.daTransacao(91)).toHaveLength(0)
  })

  it('DELETE responde 404 para anexo inexistente ou de outro lançamento', async () => {
    expect((await fetch(`${BASE}/transactions/91/attachments/999`, { method: 'DELETE' })).status).toBe(404)
    expect((await fetch(`${BASE}/transactions/90/attachments/1`, { method: 'DELETE' })).status).toBe(404)
    expect(db.anexos.daTransacao(91)).toHaveLength(1)
  })
})
