// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { CARREGAMENTO, renderizar } from '../../../test/dom.tsx'
import { FinanceiroLancamentos } from './index.tsx'

/** O `<dialog>` de um modal da tela, aberto ou não, pelo título. */
function modal(titulo: string): HTMLDialogElement {
  return screen.getByRole('heading', { name: titulo, hidden: true }).closest('dialog')!
}

async function abrirTela() {
  renderizar(<FinanceiroLancamentos inicial={{}} hoje="2026-08-25" />)
  await screen.findByText('Contrato Dev — Sprint 14', {}, CARREGAMENTO)

  return screen.getByRole('button', { name: 'Contrato Dev — Sprint 14' })
}

describe('Lançamentos: detalhe ao clicar na linha', () => {
  it('o clique na linha abre o detalhe já com os anexos da lista, e o ✕ fecha', async () => {
    const usuario = userEvent.setup()
    const linha = await abrirTela()
    expect(linha.getAttribute('aria-haspopup')).toBe('dialog')
    await usuario.click(linha)

    const detalhe = modal('Detalhes do lançamento')
    expect(detalhe.open).toBe(true)
    // Os dados da lista bastam para abrir: nada de esperar a busca do detalhe.
    expect(within(detalhe).getByRole('link', { name: 'Abrir NF-2891.pdf' })).toBeTruthy()

    await usuario.click(within(detalhe).getAllByRole('button', { name: '✕' })[0])
    expect(detalhe.open).toBe(false)
  })

  it('Enter na linha focada abre o detalhe', async () => {
    const usuario = userEvent.setup()
    ;(await abrirTela()).focus()

    await usuario.keyboard('{Enter}')

    expect(modal('Detalhes do lançamento').open).toBe(true)
  })

  it('as ações da linha abrem a própria tela, e não o detalhe', async () => {
    const usuario = userEvent.setup()
    const linha = (await abrirTela()).closest('li')!

    const editar = within(linha).getByRole<HTMLButtonElement>('button', { name: 'Editar lançamento' })
    // Editar espera as referências do formulário.
    await waitFor(() => expect(editar.disabled).toBe(false))
    await usuario.click(editar)
    expect(modal('Editar lançamento').open).toBe(true)
    expect(modal('Detalhes do lançamento').open).toBe(false)

    await usuario.click(within(modal('Editar lançamento')).getAllByRole('button', { name: '✕' })[0])
    await usuario.click(within(linha).getByRole('button', { name: 'Excluir lançamento' }))
    expect(modal('Excluir lançamento').open).toBe(true)
    expect(modal('Detalhes do lançamento').open).toBe(false)
  })
})
