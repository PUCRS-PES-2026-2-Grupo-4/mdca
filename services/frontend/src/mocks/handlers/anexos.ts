import { delay, http, HttpResponse } from 'msw'
import { db } from '../db.ts'
import { paraAttachment } from '../serializar.ts'
import { erro, rota } from './rota.ts'

/** O contrato não fixa limites; o mock adota os de um comprovante comum. */
const TIPOS_ACEITOS = ['application/pdf', 'image/png', 'image/jpeg']
const TAMANHO_MAXIMO = 5 * 1024 * 1024

export const anexos = [
  // Contrato 2.1: upload em multipart/form-data, campo `file`.
  http.post(rota('/transactions/:id/attachments'), async ({ params, request }) => {
    await delay()

    const transactionId = Number(params.id)
    if (!db.transacoes.obter(transactionId)) return erro(404, 'Lançamento não encontrado.')

    const arquivo = (await request.formData()).get('file')
    if (!(arquivo instanceof File)) return erro(400, 'Envie o arquivo no campo "file".')
    if (!TIPOS_ACEITOS.includes(arquivo.type)) {
      return erro(400, 'Tipo de arquivo não aceito. Envie PDF, PNG ou JPG.')
    }
    if (arquivo.size > TAMANHO_MAXIMO) return erro(400, 'Arquivo maior que 5 MB.')

    const anexo = db.anexos.inserir({
      transactionId,
      name: arquivo.name,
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
