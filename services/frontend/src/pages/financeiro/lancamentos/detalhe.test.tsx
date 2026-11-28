// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { listarLancamentos } from '../../../api/services/financeiro/lancamentos/listar-lancamentos.ts'
import { armarFalha } from '../../../mocks/falhas.ts'
import { renderizar } from '../../../test/dom.tsx'
import DetalheDoLancamento from './detalhe.tsx'

async function abrir(id: number, antes?: () => void) {
  const { lancamentos } = await listarLancamentos({ mes: '2026-08' })
  antes?.()
  const onClose = vi.fn()
  renderizar(<DetalheDoLancamento lancamento={lancamentos.find((item) => item.id === id)!} onClose={onClose} />)

  return { onClose, dialogo: within(screen.getByRole('dialog')) }
}

describe('DetalheDoLancamento', () => {
  it('carrega e mostra os campos do lançamento e os anexos', async () => {
    const { dialogo } = await abrir(90)

    expect(dialogo.getByLabelText('Carregando o lançamento')).toBeTruthy()
    expect(await dialogo.findByText('Doação mensal — Parceiro A')).toBeTruthy()
    expect(dialogo.getByText('+R$ 15.000,00')).toBeTruthy()
    expect(dialogo.getByText('20/08/2026')).toBeTruthy()
    expect(dialogo.getByText('Pago')).toBeTruthy()
    expect(dialogo.getByText('Mensal, sem data de fim')).toBeTruthy()
    expect(dialogo.getByRole('img', { name: 'comprovante-pix.png' })).toBeTruthy()
  })

  it('arquivo que não é imagem aparece com link de download', async () => {
    const { dialogo } = await abrir(91)

    const link = await dialogo.findByRole('link', { name: 'Baixar NF-2891.pdf' })
    expect(link.getAttribute('href')).toMatch(/^blob:/)
  })

  it('sem anexos, diz que não há', async () => {
    const { dialogo } = await abrir(87)

    expect(await dialogo.findByText('Nenhum anexo neste lançamento.')).toBeTruthy()
  })

  it('mostra o erro e tenta de novo', async () => {
    // Depois da busca da lista: `:id` também casaria com `/transactions/search`.
    const { dialogo } = await abrir(91, () =>
      armarFalha({ metodo: 'GET', caminho: '/transactions/:id', status: 500, vezes: 1 }),
    )

    expect(await dialogo.findByText('Não foi possível carregar o lançamento')).toBeTruthy()
    await userEvent.click(dialogo.getByRole('button', { name: 'Tentar de novo' }))

    expect(await dialogo.findByText('Contrato Dev — Sprint 14')).toBeTruthy()
  })

  it('fecha pelo botão ✕ e pelo Esc (evento close do dialog)', async () => {
    const { onClose, dialogo } = await abrir(91)

    await userEvent.click(dialogo.getAllByRole('button', { name: '✕' })[0])
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent(screen.getByRole('dialog'), new Event('close'))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
