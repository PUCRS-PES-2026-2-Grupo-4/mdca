// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { CARREGAMENTO, renderizar } from '../../../test/dom.tsx'
import FinanceiroContas from './index.tsx'

type Usuario = ReturnType<typeof userEvent.setup>

function dialogo(titulo: string): HTMLDialogElement {
  return screen.getByRole('heading', { name: titulo, hidden: true }).closest('dialog')!
}

async function abrirCriacao(usuario: Usuario) {
  const botao = screen.getByRole<HTMLButtonElement>('button', { name: '+ Nova conta' })
  // O botão espera os projetos do select.
  await waitFor(() => expect(botao.disabled).toBe(false), CARREGAMENTO)
  await usuario.click(botao)
  expect(dialogo('Nova Conta').open).toBe(true)
}

describe('Contas', () => {
  it('lista as contas de todos os projetos, com o nome do projeto, e filtra por projeto', async () => {
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)

    await screen.findByText('Poupança — Caixa', {}, CARREGAMENTO)
    expect(screen.getByText('Conta Corrente — Banco do Brasil')).toBeTruthy()
    expect(screen.getByText('Caixa físico')).toBeTruthy()

    await usuario.selectOptions(screen.getByLabelText('Projeto'), 'Reforço Escolar')
    expect(screen.getByText('Poupança — Caixa')).toBeTruthy()
    expect(screen.queryByText('Caixa físico')).toBeNull()

    await usuario.selectOptions(screen.getByLabelText('Projeto'), 'Inclusão Digital')
    expect(screen.getByText('Nenhuma conta neste projeto.')).toBeTruthy()
  })

  it('cria a conta no projeto escolhido e ela aparece na lista', async () => {
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)
    await screen.findByText('Poupança — Caixa', {}, CARREGAMENTO)

    await abrirCriacao(usuario)
    const modal = within(dialogo('Nova Conta'))
    await usuario.click(modal.getByRole('button', { name: 'Salvar' }))
    expect(modal.getByText('Escolha o projeto da conta.')).toBeTruthy()
    expect(modal.getByText('Informe o nome da conta.')).toBeTruthy()

    await usuario.selectOptions(modal.getByLabelText('Projeto *'), 'Inclusão Digital')
    await usuario.type(modal.getByLabelText('Nome da conta *'), 'Caixa da oficina')
    await usuario.type(modal.getByLabelText('Banco *'), 'Caixa interno')
    await usuario.type(modal.getByLabelText('Agência *'), '0000')
    await usuario.type(modal.getByLabelText('Número *'), '0001')
    await usuario.click(modal.getByRole('button', { name: 'Salvar' }))

    await screen.findByText('Conta criada.', {}, CARREGAMENTO)
    expect(dialogo('Nova Conta').open).toBe(false)
    expect(await screen.findByText('Caixa da oficina')).toBeTruthy()
  })

  it('na edição, o projeto fica travado', async () => {
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)
    await screen.findByText('Poupança — Caixa', {}, CARREGAMENTO)

    await usuario.click(screen.getByRole('button', { name: 'Editar Poupança — Caixa' }))
    const modal = within(dialogo('Editar Conta'))
    expect(modal.getByLabelText<HTMLSelectElement>('Projeto *').disabled).toBe(true)

    const nome = modal.getByLabelText('Nome da conta *')
    await usuario.clear(nome)
    await usuario.type(nome, 'Poupança da escola')
    await usuario.click(modal.getByRole('button', { name: 'Salvar' }))

    await screen.findByText('Conta atualizada.', {}, CARREGAMENTO)
    expect(await screen.findByText('Poupança da escola')).toBeTruthy()
  })

  it('não exclui conta com lançamentos e explica o motivo', async () => {
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)
    await screen.findByText('Poupança — Caixa', {}, CARREGAMENTO)

    await usuario.click(screen.getByRole('button', { name: 'Excluir Conta Corrente — Banco do Brasil' }))
    const modal = within(dialogo('Excluir Conta'))
    await usuario.click(modal.getByRole('button', { name: 'Sim, excluir' }))

    expect(await modal.findByText('Esta conta tem lançamentos e não pode ser excluída.', {}, CARREGAMENTO)).toBeTruthy()
    expect(dialogo('Excluir Conta').open).toBe(true)
  })
})
