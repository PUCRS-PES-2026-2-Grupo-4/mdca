// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderizar } from '../../../test/dom.tsx'
import PendenciasPage from './index.tsx'

function detalhe(): HTMLDialogElement {
  return screen.getByRole('heading', { name: 'Detalhes do lançamento', hidden: true }).closest('dialog')!
}

async function abrirTela() {
  renderizar(<PendenciasPage />)

  return screen.findByRole('button', { name: 'Folha de pagamento — Agosto' })
}

describe('Pendências: detalhe ao clicar na linha', () => {
  it('o clique na linha abre o detalhe, que busca o lançamento completo', async () => {
    const usuario = userEvent.setup()
    const linha = await abrirTela()
    expect(linha.getAttribute('aria-haspopup')).toBe('dialog')

    await usuario.click(linha)

    expect(detalhe().open).toBe(true)
    // A recorrência só vem no detalhe: o resumo da pendência não a traz.
    expect(await within(detalhe()).findByText('Mensal, sem data de fim')).toBeTruthy()
  })

  it('Enter na linha focada abre o detalhe', async () => {
    const usuario = userEvent.setup()
    ;(await abrirTela()).focus()

    await usuario.keyboard('{Enter}')

    expect(detalhe().open).toBe(true)
  })

  it('"Marcar como pago" registra o pagamento e não abre o detalhe', async () => {
    const usuario = userEvent.setup()
    const linha = (await abrirTela()).closest('li')!

    await usuario.click(within(linha).getByRole('button', { name: 'Marcar como pago' }))

    expect(await screen.findByText('Pagamento registrado.')).toBeTruthy()
    expect(detalhe().open).toBe(false)
  })
})
