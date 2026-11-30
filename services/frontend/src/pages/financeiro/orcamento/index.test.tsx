// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { CARREGAMENTO, renderizar } from '../../../test/dom.tsx'
import FinanceiroOrcamento from './index.tsx'

type Usuario = ReturnType<typeof userEvent.setup>

function modalDeCriacao(): HTMLDialogElement {
  return screen.getByRole('heading', { name: 'Novo Orçamento', hidden: true }).closest('dialog')!
}

/** Os campos do formulário não têm rótulo ligado: acha pelo `name`. */
function campo<T extends HTMLInputElement | HTMLSelectElement>(nome: string): T {
  return modalDeCriacao().querySelector<T>(`[name="${nome}"]`)!
}

async function abrirCriacao(usuario: Usuario) {
  const botao = screen.getByRole<HTMLButtonElement>('button', { name: '+ Novo orçamento' })
  // O botão espera os projetos do select.
  await waitFor(() => expect(botao.disabled).toBe(false), CARREGAMENTO)
  await usuario.click(botao)
  expect(modalDeCriacao().open).toBe(true)
}

describe('Orçamento: "+ Novo orçamento" abre sempre limpo', () => {
  it('depois de criar, o formulário reaberto não traz o projeto, o valor e o período anteriores', async () => {
    const usuario = userEvent.setup()
    renderizar(<FinanceiroOrcamento />)

    await abrirCriacao(usuario)
    await usuario.selectOptions(campo('projetoId'), '1')
    await usuario.type(campo('valorTotal'), '1200')
    await usuario.selectOptions(campo('periodo'), 'Anual')
    await usuario.click(within(modalDeCriacao()).getByRole('button', { name: 'Salvar Orçamento' }))
    await screen.findByText('Orçamento criado.', {}, CARREGAMENTO)
    expect(modalDeCriacao().open).toBe(false)

    await abrirCriacao(usuario)
    expect(campo('projetoId').value).toBe('')
    expect(campo('valorTotal').value).toBe('')
    expect(campo('periodo').value).toBe('Mensal')
  })

  it('cancelar também descarta o que foi digitado', async () => {
    const usuario = userEvent.setup()
    renderizar(<FinanceiroOrcamento />)

    await abrirCriacao(usuario)
    await usuario.type(campo('valorTotal'), '999')
    await usuario.click(within(modalDeCriacao()).getByRole('button', { name: 'Cancelar' }))

    await abrirCriacao(usuario)
    expect(campo('valorTotal').value).toBe('')
  })
})
