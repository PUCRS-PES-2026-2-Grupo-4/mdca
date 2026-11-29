import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../client/index.ts'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { anexarArquivo } from './anexar-arquivo.ts'
import { listarLancamentos } from './listar-lancamentos.ts'
import { removerAnexo } from './remover-anexo.ts'

const pdf = new File(['%PDF-1.4'], 'nota.pdf', { type: 'application/pdf' })

describe('services de anexo', () => {
  it('anexa e devolve o anexo no tipo das telas', async () => {
    const anexo = await anexarArquivo(87, pdf)

    expect(anexo).toEqual({ id: 7, nome: 'nota.pdf', url: expect.stringMatching(/^blob:/) })

    const { lancamentos } = await listarLancamentos({ mes: '2026-08' })
    expect(lancamentos.find((lancamento) => lancamento.id === 87)?.anexos).toEqual([anexo])
  })

  it('remove o anexo', async () => {
    await expect(removerAnexo(91, 1)).resolves.toBeUndefined()

    const { lancamentos } = await listarLancamentos({ mes: '2026-08' })
    expect(lancamentos.find((lancamento) => lancamento.id === 91)?.anexos).toEqual([])
  })

  it('repassa a recusa do backend com a mensagem', async () => {
    const texto = new File(['oi'], 'notas.txt', { type: 'text/plain' })

    await expect(anexarArquivo(87, texto)).rejects.toMatchObject({
      status: 400,
      message: 'O conteúdo do arquivo não é um PDF, PNG ou JPG válido.',
    })
  })

  it('repassa a falha do servidor', async () => {
    armarFalha({ metodo: 'POST', caminho: '/transactions/:id/attachments', status: 500 })

    await expect(anexarArquivo(87, pdf)).rejects.toBeInstanceOf(ApiError)
    await expect(removerAnexo(91, 999)).rejects.toMatchObject({ status: 404 })
  })
})
