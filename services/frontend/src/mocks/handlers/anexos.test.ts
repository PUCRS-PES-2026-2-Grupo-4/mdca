import { describe, expect, it } from 'vitest'
import { db } from '../db.ts'

const BASE = 'http://localhost/api/financeiro'

function formularioCom(arquivo?: File): FormData {
  const formulario = new FormData()
  if (arquivo) formulario.append('file', arquivo)

  return formulario
}

const pdf = (nome = 'nota.pdf') => new File(['%PDF-1.4 conteúdo'], nome, { type: 'application/pdf' })
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
const grande = new Uint8Array(5 * 1024 * 1024 + 1)
grande.set(new TextEncoder().encode('%PDF-1.4'))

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

  it('aceita PNG e JPG, e a extensão vale sem diferenciar maiúsculas', async () => {
    expect((await anexar(87, formularioCom(new File([PNG], 'foto.png', { type: 'image/png' })))).status).toBe(201)
    expect((await anexar(87, formularioCom(new File([JPEG], 'foto.jpg', { type: 'image/jpeg' })))).status).toBe(201)
    expect((await anexar(87, formularioCom(new File([JPEG], 'foto.jpeg', { type: 'image/jpeg' })))).status).toBe(201)
    expect((await anexar(87, formularioCom(pdf('doc.PDF')))).status).toBe(201)
  })

  it('aceita nome de exatamente 255 caracteres, contando pontos de código', async () => {
    // 251 emojis são 502 unidades UTF-16, mas 251 caracteres, como o financial-service conta.
    for (const nome of [`${'a'.repeat(251)}.pdf`, `${'ç'.repeat(251)}.pdf`, `${'😀'.repeat(251)}.pdf`]) {
      const { status, corpo } = await anexar(87, formularioCom(pdf(nome)))

      expect(status).toBe(201)
      expect(corpo.name).toBe(nome)
    }
  })

  it('conta o nome sem os espaços das pontas e os caracteres de controle, como o backend', async () => {
    const nome = `${'a'.repeat(251)}.pdf`
    const enviados = [`  ${nome}`, `\u00a0${nome}\t`, `${'a'.repeat(125)}\u0000\u0007${'a'.repeat(126)}.pdf`]

    for (const enviado of enviados) {
      const { status, corpo } = await anexar(87, formularioCom(pdf(enviado)))

      expect(status).toBe(201)
      expect(corpo.name).toBe(nome)
    }
  })

  it('o tipo vem do conteúdo, não do File.type', async () => {
    const pngComoJpeg = new File([PNG], 'foto.png', { type: 'image/jpeg' })

    expect((await anexar(87, formularioCom(pngComoJpeg))).status).toBe(201)
  })

  it.each([
    ['sem o campo file', formularioCom(), 'Envie o arquivo no campo "file".'],
    ['conteúdo não aceito', formularioCom(new File(['a,b'], 'planilha.csv', { type: 'text/csv' })), 'O conteúdo do arquivo não é um PDF, PNG ou JPG válido.'],
    ['conteúdo inválido com File.type de PDF', formularioCom(new File(['oi'], 'nota.pdf', { type: 'application/pdf' })), 'O conteúdo do arquivo não é um PDF, PNG ou JPG válido.'],
    ['PDF com extensão .zip', formularioCom(pdf('nota.zip')), 'A extensão do arquivo não corresponde ao conteúdo. Envie PDF, PNG ou JPG.'],
    ['JPEG com extensão .png', formularioCom(new File([JPEG], 'foto.png', { type: 'image/png' })), 'A extensão do arquivo não corresponde ao conteúdo. Envie PDF, PNG ou JPG.'],
    ['nome sem extensão', formularioCom(pdf('nota')), 'A extensão do arquivo não corresponde ao conteúdo. Envie PDF, PNG ou JPG.'],
    ['maior que 5 MB', formularioCom(new File([grande], 'grande.pdf', { type: 'application/pdf' })), 'Arquivo maior que 5 MB.'],
    ['nome com 256 caracteres', formularioCom(pdf(`${'a'.repeat(252)}.pdf`)), 'Nome do arquivo muito longo (máx. 255 caracteres).'],
    ['nome com 256 caracteres fora do BMP', formularioCom(pdf(`${'😀'.repeat(252)}.pdf`)), 'Nome do arquivo muito longo (máx. 255 caracteres).'],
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
