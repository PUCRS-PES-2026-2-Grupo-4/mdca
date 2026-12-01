// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Referencias } from '../../../../../api/services/financeiro/referencias/types.ts'
import { renderizar } from '../../../../../test/dom.tsx'
import LancamentoForm from './index.tsx'

const REFERENCIAS: Referencias = {
  categorias: [{ id: 1, nome: 'Doações', tipo: 'receita' }],
  projetos: [
    { id: 5, nome: 'Geral' },
    { id: 1, nome: 'Reforço Escolar' },
    { id: 4, nome: 'Saúde em Movimento' },
  ],
  contas: [
    { id: 1, nome: 'Conta Corrente — Banco do Brasil', projetoId: 5 },
    { id: 2, nome: 'Poupança — Caixa', projetoId: 1 },
    { id: 3, nome: 'Conta PJ — Sicredi', projetoId: 5 },
  ],
  parceiros: [],
}

function abrir() {
  const onSubmit = vi.fn()
  renderizar(
    <LancamentoForm referencias={REFERENCIAS} dataPadrao="2026-08-25" onSubmit={onSubmit} onCancel={() => {}} />,
  )

  return { onSubmit, conta: screen.getByLabelText<HTMLSelectElement>('Conta / Caixa') }
}

const opcoes = (select: HTMLSelectElement) =>
  [...select.options].filter((opcao) => opcao.value !== '').map((opcao) => opcao.text)

async function preencherObrigatorios(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.type(screen.getByLabelText('Descrição'), 'Doação')
  await usuario.type(screen.getByLabelText('Valor'), '10000')
}

describe('LancamentoForm: conta do projeto', () => {
  it('oferece só as contas do projeto escolhido e já vem com a primeira delas', () => {
    const { conta } = abrir()

    expect(opcoes(conta)).toEqual(['Conta Corrente — Banco do Brasil', 'Conta PJ — Sicredi'])
    expect(conta.value).toBe('1')
  })

  it('ao trocar o projeto, a conta passa para uma do projeto novo', async () => {
    const usuario = userEvent.setup()
    const { onSubmit, conta } = abrir()

    await usuario.selectOptions(screen.getByLabelText('Projeto'), 'Reforço Escolar')
    expect(opcoes(conta)).toEqual(['Poupança — Caixa'])
    expect(conta.value).toBe('2')

    await preencherObrigatorios(usuario)
    await usuario.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ projetoId: 1, contaId: 2 }), [])
  })

  it('mantém a conta escolhida quando ela é do projeto', async () => {
    const usuario = userEvent.setup()
    const { conta } = abrir()

    await usuario.selectOptions(conta, 'Conta PJ — Sicredi')
    await usuario.selectOptions(screen.getByLabelText('Projeto'), 'Reforço Escolar')
    await usuario.selectOptions(screen.getByLabelText('Projeto'), 'Geral')

    expect(conta.value).toBe('1')
  })

  it('projeto sem conta: avisa onde cadastrar e não deixa salvar', async () => {
    const usuario = userEvent.setup()
    const { onSubmit, conta } = abrir()

    await usuario.selectOptions(screen.getByLabelText('Projeto'), 'Saúde em Movimento')
    expect(opcoes(conta)).toEqual([])
    expect(screen.getByText('Este projeto ainda não tem conta: cadastre em Financeiro → Contas.')).toBeTruthy()

    await preencherObrigatorios(usuario)
    await usuario.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(screen.getByText('Escolha uma conta deste projeto.')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
