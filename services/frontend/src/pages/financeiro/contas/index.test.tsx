// @vitest-environment jsdom
import { useQuery } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { criarConta, removerConta } from '../../../api/services/financeiro/contas/escrever-conta.ts'
import { contasQueryOptions } from '../../../api/services/financeiro/referencias/listar-contas.ts'
import { armarFalha } from '../../../mocks/falhas.ts'
import { rota } from '../../../mocks/handlers/rota.ts'
import { servidor } from '../../../mocks/node.ts'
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

async function preencher(
  usuario: Usuario,
  modal: ReturnType<typeof within>,
  campos: Partial<Record<'Nome da conta *' | 'Banco *' | 'Agência *' | 'Número *', string>>,
) {
  for (const [rotulo, valor] of Object.entries(campos)) {
    const campo = modal.getByLabelText(rotulo)
    await usuario.clear(campo)
    await usuario.type(campo, valor)
  }
}

/** Mostra o lookup `GET /accounts`, que alimenta o select do formulário de lançamento. */
function LookupDeContas() {
  const { data } = useQuery(contasQueryOptions())

  return <ul aria-label="lookup de contas">{data?.map((conta) => <li key={conta.id}>{conta.nome}</li>)}</ul>
}

describe('Contas', () => {
  it('lista as contas de todos os projetos, com o nome do projeto, e filtra por projeto', async () => {
    servidor.use(http.get(rota('/projects/4/accounts'), () => HttpResponse.json([])))
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)

    await screen.findByText('Poupança — Caixa', {}, CARREGAMENTO)
    expect(screen.getByText('Conta Corrente — Banco do Brasil')).toBeTruthy()
    expect(screen.getByText('Caixa físico')).toBeTruthy()

    await usuario.selectOptions(screen.getByLabelText('Projeto'), 'Reforço Escolar')
    expect(screen.getByText('Poupança — Caixa')).toBeTruthy()
    expect(screen.queryByText('Caixa físico')).toBeNull()

    await usuario.selectOptions(screen.getByLabelText('Projeto'), 'Saúde em Movimento')
    expect(screen.getByText('Nenhuma conta neste projeto.')).toBeTruthy()

    // Dá para tirar o filtro sem sair da tela.
    await usuario.selectOptions(screen.getByLabelText('Projeto'), 'Todos os projetos')
    expect(screen.getByText('Caixa físico')).toBeTruthy()
    expect(screen.getByText('Poupança — Caixa')).toBeTruthy()
  })

  it('se um projeto falha ao carregar, mostra as contas dos outros e tenta de novo só o que falhou', async () => {
    armarFalha({ metodo: 'GET', caminho: '/projects/3/accounts', status: 500, vezes: 1 })
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)

    const aviso = await screen.findByText(/Não foi possível carregar as contas de/, {}, CARREGAMENTO)
    expect(aviso.textContent).toContain('Inclusão Digital')
    expect(await screen.findByText('Conta Corrente — Banco do Brasil', {}, CARREGAMENTO)).toBeTruthy()
    expect(screen.queryByText('Conta Corrente — Banrisul')).toBeNull()

    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(await screen.findByText('Conta Corrente — Banrisul', {}, CARREGAMENTO)).toBeTruthy()
    expect(screen.queryByText(/Não foi possível carregar as contas de/)).toBeNull()
  })

  it('cria a conta no projeto escolhido e ela aparece na lista e no lookup dos lançamentos', async () => {
    const usuario = userEvent.setup()
    renderizar(
      <>
        <FinanceiroContas />
        <LookupDeContas />
      </>,
    )
    const lookup = within(screen.getByRole('list', { name: 'lookup de contas' }))
    await lookup.findByText('Poupança — Caixa', {}, CARREGAMENTO)

    await abrirCriacao(usuario)
    const modal = within(dialogo('Nova Conta'))
    await usuario.click(modal.getByRole('button', { name: 'Salvar' }))
    expect(modal.getByText('Escolha o projeto da conta.')).toBeTruthy()
    expect(modal.getByText('Informe o nome da conta.')).toBeTruthy()

    await usuario.selectOptions(modal.getByLabelText('Projeto *'), 'Inclusão Digital')
    await preencher(usuario, modal, {
      'Nome da conta *': 'Caixa da oficina',
      'Banco *': 'Caixa interno',
      'Agência *': '0000',
      'Número *': '0003',
    })
    await usuario.click(modal.getByRole('button', { name: 'Salvar' }))

    await screen.findByText('Conta criada.', {}, CARREGAMENTO)
    expect(dialogo('Nova Conta').open).toBe(false)
    expect(await screen.findAllByText('Caixa da oficina')).toHaveLength(2)
    expect(lookup.getByText('Caixa da oficina')).toBeTruthy()
  })

  it('conta repetida ao criar: explica e mantém o modal aberto', async () => {
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)
    await screen.findByText('Poupança — Caixa', {}, CARREGAMENTO)

    await abrirCriacao(usuario)
    const modal = within(dialogo('Nova Conta'))
    await usuario.selectOptions(modal.getByLabelText('Projeto *'), 'Reforço Escolar')
    await preencher(usuario, modal, {
      'Nome da conta *': 'Outra poupança',
      'Banco *': 'Caixa Econômica Federal',
      'Agência *': '0456',
      'Número *': '00012345-6',
    })
    await usuario.click(modal.getByRole('button', { name: 'Salvar' }))

    expect(
      await modal.findByText('Este projeto já tem uma conta com o mesmo banco, agência e número.', {}, CARREGAMENTO),
    ).toBeTruthy()
    expect(dialogo('Nova Conta').open).toBe(true)
  })

  it('na edição, o projeto fica travado', async () => {
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)
    await screen.findByText('Poupança — Caixa', {}, CARREGAMENTO)

    await usuario.click(screen.getByRole('button', { name: 'Editar Poupança — Caixa' }))
    const modal = within(dialogo('Editar Conta'))
    expect(modal.getByLabelText<HTMLSelectElement>('Projeto *').disabled).toBe(true)

    await preencher(usuario, modal, { 'Nome da conta *': 'Poupança da escola' })
    await usuario.click(modal.getByRole('button', { name: 'Salvar' }))

    await screen.findByText('Conta atualizada.', {}, CARREGAMENTO)
    expect(await screen.findByText('Poupança da escola')).toBeTruthy()
  })

  it('conta repetida ao editar: explica e mantém o modal aberto', async () => {
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)
    await screen.findByText('Caixa físico', {}, CARREGAMENTO)

    // "Caixa físico" e "Conta PJ — Sicredi" são do mesmo projeto (Geral).
    await usuario.click(screen.getByRole('button', { name: 'Editar Caixa físico' }))
    const modal = within(dialogo('Editar Conta'))
    await preencher(usuario, modal, { 'Banco *': 'Sicredi', 'Agência *': '0101', 'Número *': '55555-0' })
    await usuario.click(modal.getByRole('button', { name: 'Salvar' }))

    expect(
      await modal.findByText('Este projeto já tem uma conta com o mesmo banco, agência e número.', {}, CARREGAMENTO),
    ).toBeTruthy()
    expect(dialogo('Editar Conta').open).toBe(true)
  })

  it('exclui a conta sem vínculos: toast e a linha some', async () => {
    await criarConta({ projetoId: 4, nome: 'Caixa provisório', banco: 'Caixa interno', agencia: '0000', numero: '0009' })
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)
    await screen.findByText('Caixa provisório', {}, CARREGAMENTO)

    await usuario.click(screen.getByRole('button', { name: 'Excluir Caixa provisório' }))
    await usuario.click(within(dialogo('Excluir Conta')).getByRole('button', { name: 'Sim, excluir' }))

    await screen.findByText('Conta excluída.', {}, CARREGAMENTO)
    expect(dialogo('Excluir Conta').open).toBe(false)
    await waitFor(() => expect(screen.queryByText('Caixa provisório')).toBeNull(), CARREGAMENTO)
  })

  it('não exclui conta com lançamentos e explica o motivo', async () => {
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)
    await screen.findByText('Poupança — Caixa', {}, CARREGAMENTO)

    await usuario.click(screen.getByRole('button', { name: 'Excluir Conta Corrente — Banco do Brasil' }))
    const modal = within(dialogo('Excluir Conta'))
    await usuario.click(modal.getByRole('button', { name: 'Sim, excluir' }))

    expect(
      await modal.findByText(
        'Esta conta tem lançamentos ou orçamentos vinculados e não pode ser excluída.',
        {},
        CARREGAMENTO,
      ),
    ).toBeTruthy()
    expect(dialogo('Excluir Conta').open).toBe(true)
  })

  it('conta já excluída por outra pessoa: avisa em português e tira a linha da lista', async () => {
    const conta = await criarConta({
      projetoId: 4,
      nome: 'Caixa provisório',
      banco: 'Caixa interno',
      agencia: '0000',
      numero: '0009',
    })
    const usuario = userEvent.setup()
    renderizar(<FinanceiroContas />)
    await screen.findByText('Caixa provisório', {}, CARREGAMENTO)

    await removerConta(conta)
    await usuario.click(screen.getByRole('button', { name: 'Excluir Caixa provisório' }))
    const modal = within(dialogo('Excluir Conta'))
    await usuario.click(modal.getByRole('button', { name: 'Sim, excluir' }))

    expect(await modal.findByText('Esta conta não existe mais.', {}, CARREGAMENTO)).toBeTruthy()
    await waitFor(
      () => expect(screen.queryByRole('button', { name: 'Excluir Caixa provisório' })).toBeNull(),
      CARREGAMENTO,
    )
  })
})
