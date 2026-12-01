// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { describe, expect, it } from 'vitest'
import { rota } from '../../../mocks/handlers/rota.ts'
import { servidor } from '../../../mocks/node.ts'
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

  it('não fecha enquanto o orçamento salva, e fecha quando termina', async () => {
    const usuario = userEvent.setup()
    let soltar!: () => void
    const solta = new Promise<void>((resolver) => {
      soltar = resolver
    })
    // Sem resposta, segue para o handler do mock depois de soltar.
    servidor.use(
      http.post(rota('/budgets'), async () => {
        await solta
      }),
    )
    renderizar(<FinanceiroOrcamento />)

    await abrirCriacao(usuario)
    await usuario.selectOptions(campo('projetoId'), '1')
    await usuario.type(campo('valorTotal'), '1200')
    await usuario.selectOptions(campo('periodo'), 'Anual')
    const dialogo = modalDeCriacao()
    await usuario.click(within(dialogo).getByRole('button', { name: 'Salvar Orçamento' }))

    expect(within(dialogo).getByRole<HTMLButtonElement>('button', { name: 'Cancelar' }).disabled).toBe(true)
    expect(within(dialogo).getByRole<HTMLButtonElement>('button', { name: '✕' }).disabled).toBe(true)
    const esc = new Event('cancel', { cancelable: true })
    dialogo.dispatchEvent(esc)
    expect(esc.defaultPrevented).toBe(true)
    await usuario.click(within(dialogo).getByRole('button', { name: 'fechar', hidden: true }))
    expect(dialogo.open).toBe(true)

    soltar()
    await screen.findByText('Orçamento criado.', {}, CARREGAMENTO)
    expect(dialogo.open).toBe(false)
  })
})
