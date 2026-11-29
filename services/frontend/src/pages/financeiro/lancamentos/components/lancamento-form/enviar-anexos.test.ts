import { describe, expect, it } from 'vitest'
import { armarFalha } from '../../../../../mocks/falhas.ts'
import { listarLancamentos } from '../../../../../api/services/financeiro/lancamentos/listar-lancamentos.ts'
import { descreverAnexosComFalha, enviarAnexos, motivoDaFalhaNoEnvio } from './enviar-anexos.ts'

const pdf = new File(['%PDF-1.4'], 'nota.pdf', { type: 'application/pdf' })
const texto = new File(['oi'], 'notas.txt', { type: 'text/plain' })
const pdfComNomeDePng = new File(['%PDF-1.4'], 'recibo.png', { type: 'image/png' })

async function anexosDo(id: number) {
  const { lancamentos } = await listarLancamentos({ mes: '2026-08' })

  return lancamentos.find((lancamento) => lancamento.id === id)?.anexos.map((anexo) => anexo.nome)
}

describe('enviarAnexos (criar lançamento e nova contribuição)', () => {
  it('sem falhas, devolve lista vazia e todos sobem', async () => {
    await expect(enviarAnexos(87, [pdf])).resolves.toEqual([])

    expect(await anexosDo(87)).toEqual(['nota.pdf'])
  })

  it('devolve nome e motivo do servidor de cada arquivo recusado, e os outros sobem', async () => {
    const falhas = await enviarAnexos(87, [texto, pdf, pdfComNomeDePng])

    expect(falhas).toEqual([
      { nome: 'notas.txt', motivo: 'O conteúdo do arquivo não é um PDF, PNG ou JPG válido.' },
      {
        nome: 'recibo.png',
        motivo: 'A extensão do arquivo não corresponde ao conteúdo. Envie PDF, PNG ou JPG.',
      },
    ])
    expect(await anexosDo(87)).toEqual(['nota.pdf'])
  })

  it('repassa a mensagem do servidor também quando ele falha', async () => {
    armarFalha({
      metodo: 'POST',
      caminho: '/transactions/:id/attachments',
      status: 500,
      mensagem: 'Armazenamento indisponível.',
    })

    await expect(enviarAnexos(87, [pdf])).resolves.toEqual([
      { nome: 'nota.pdf', motivo: 'Armazenamento indisponível.' },
    ])
  })
})

describe('motivoDaFalhaNoEnvio (o mesmo da edição, em use-anexos)', () => {
  it('cai no texto genérico quando o erro não veio do servidor', () => {
    expect(motivoDaFalhaNoEnvio(new TypeError('Failed to fetch'))).toBe('Não foi possível enviar o arquivo.')
  })
})

describe('descreverAnexosComFalha', () => {
  it('um anexo: quantidade no singular, nome e motivo', () => {
    expect(descreverAnexosComFalha([{ nome: 'notas.txt', motivo: 'Tipo não aceito.' }])).toBe(
      '1 anexo não foi enviado — notas.txt: Tipo não aceito.',
    )
  })

  it('vários anexos: plural e cada nome com o seu motivo, sempre terminando em ponto', () => {
    expect(
      descreverAnexosComFalha([
        { nome: 'a.txt', motivo: 'Tipo não aceito' },
        { nome: 'b.pdf', motivo: 'Arquivo maior que 5 MB.' },
      ]),
    ).toBe('2 anexos não foram enviados — a.txt: Tipo não aceito. b.pdf: Arquivo maior que 5 MB.')
  })
})
