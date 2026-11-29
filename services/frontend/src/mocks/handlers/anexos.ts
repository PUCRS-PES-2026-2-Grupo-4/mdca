import { delay, http, HttpResponse } from 'msw'
import { db } from '../db.ts'
import { paraAttachment } from '../serializar.ts'
import { erro, rota } from './rota.ts'

/** O contrato não fixa limites; o mock adota os de um comprovante comum. */
const TAMANHO_MAXIMO = 5 * 1024 * 1024

/** Como `attachments.name VARCHAR(255)` do financial-service: conta caracteres, não bytes. */
const NOME_MAXIMO = 255

/**
 * Como o financial-service: o tipo vem da assinatura no byte 0 (o `File.type` do cliente é
 * ignorado) e a extensão do nome tem de ser uma das do tipo detectado.
 */
const ASSINATURAS = [
  { bytes: [0x25, 0x50, 0x44, 0x46, 0x2d], extensoes: ['.pdf'] }, // %PDF-
  { bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], extensoes: ['.png'] },
  { bytes: [0xff, 0xd8, 0xff], extensoes: ['.jpg', '.jpeg'] },
]

/**
 * Como o `sanitizeName` do financial-service: tira caracteres de controle (Cc) e os espaços
 * das pontas (`White_Space`, o mesmo conjunto do `unicode.IsSpace` do Go, NBSP incluído).
 */
function limparNome(nome: string): string {
  return nome.replace(/\p{Cc}/gu, '').replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '')
}

async function extensoesDoConteudo(arquivo: File): Promise<string[] | undefined> {
  const inicio = new Uint8Array(await arquivo.slice(0, 8).arrayBuffer())

  return ASSINATURAS.find(({ bytes }) => bytes.every((byte, i) => inicio[i] === byte))?.extensoes
}

export const anexos = [
  // Contrato 2.1: upload em multipart/form-data, campo `file`.
  http.post(rota('/transactions/:id/attachments'), async ({ params, request }) => {
    await delay()

    const transactionId = Number(params.id)
    if (!db.transacoes.obter(transactionId)) return erro(404, 'Lançamento não encontrado.')

    const arquivo = (await request.formData()).get('file')
    if (!(arquivo instanceof File)) return erro(400, 'Envie o arquivo no campo "file".')
    const extensoes = await extensoesDoConteudo(arquivo)
    if (!extensoes) return erro(400, 'O conteúdo do arquivo não é um PDF, PNG ou JPG válido.')
    const nome = limparNome(arquivo.name)
    const extensao = /\.[^.]*$/.exec(nome.toLowerCase())?.[0] ?? ''
    if (!extensoes.includes(extensao)) {
      return erro(400, 'A extensão do arquivo não corresponde ao conteúdo. Envie PDF, PNG ou JPG.')
    }
    // Pontos de código, como as runes do Go (`length` contaria unidades UTF-16).
    if ([...nome].length > NOME_MAXIMO) return erro(400, 'Nome do arquivo muito longo (máx. 255 caracteres).')
    if (arquivo.size > TAMANHO_MAXIMO) return erro(400, 'Arquivo maior que 5 MB.')

    const anexo = db.anexos.inserir({
      transactionId,
      name: nome,
      // O conteúdo fica na memória da aba, como o resto do banco do mock.
      url: URL.createObjectURL(arquivo),
    })

    return HttpResponse.json(paraAttachment(anexo), { status: 201 })
  }),

  http.delete(rota('/transactions/:id/attachments/:attachmentId'), async ({ params }) => {
    await delay()

    const anexo = db.anexos.obter(Number(params.attachmentId))
    if (!anexo || anexo.transactionId !== Number(params.id)) return erro(404, 'Anexo não encontrado.')

    db.anexos.remover(anexo.id)

    return new HttpResponse(null, { status: 204 })
  }),
]
