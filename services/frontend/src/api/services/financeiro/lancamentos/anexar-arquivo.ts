import { api } from '../../../client/index.ts'
import type { AttachmentDto } from '../contrato.ts'
import { paraAnexo } from './adaptar-lancamento.ts'
import type { Anexo } from './types.ts'

/** POST /transactions/{id}/attachments — envia um arquivo (multipart, campo `file`). */
export async function anexarArquivo(lancamentoId: number, arquivo: File): Promise<Anexo> {
  const formulario = new FormData()
  formulario.append('file', arquivo)

  const anexo = await api.enviarArquivo<AttachmentDto>(
    `/financeiro/transactions/${lancamentoId}/attachments`,
    formulario,
  )

  return paraAnexo(anexo)
}
