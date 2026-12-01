// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { db } from '../../../mocks/db.ts'
import { rota } from '../../../mocks/handlers/rota.ts'
import { servidor } from '../../../mocks/node.ts'
import { CARREGAMENTO, renderizar } from '../../../test/dom.tsx'
import { FinanceiroLancamentos } from './index.tsx'

/**
 * Upload de anexo trocado por um registro, sem rede: o `FormData` do jsdom não vira um corpo
 * multipart no `fetch` do Node (no Node 24 o envio ainda falha se a resposta demora). Cada chamada
 * é um `POST /transactions/:id/attachments` no código de verdade.
 */
const anexos = vi.hoisted(() => ({
  /** Lançamento de cada upload, na ordem. */
  enviados: [] as number[],
  /** Com uma promessa aqui, o upload só termina quando ela resolve. */
  segurar: undefined as Promise<void> | undefined,
}))

vi.mock('../../../api/services/financeiro/lancamentos/anexar-arquivo.ts', () => ({
  async anexarArquivo(lancamentoId: number, arquivo: File) {
    anexos.enviados.push(lancamentoId)
    await anexos.segurar

    return { id: 900 + anexos.enviados.length, nome: arquivo.name, url: '#' }
  },
}))

afterEach(() => {
  anexos.enviados = []
  anexos.segurar = undefined
})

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

describe('Lançamentos: card de pendentes em dezembro de 2026', () => {
  it('a receber e a pagar não se somam: o valor é o a pagar, o a receber vem à parte', async () => {
    // Caso real: pendentes −99,90, −800 (planejado), +300 (entrada), −2000 e −250.
    const [modelo] = db.transacoes.listar()
    for (const [type, amountCents] of [
      ['saida', 9_990],
      ['planejado', 80_000],
      ['entrada', 30_000],
      ['saida', 200_000],
      ['saida', 25_000],
    ] as const) {
      db.transacoes.inserir({ ...modelo, type, status: 'pendente', amountCents, date: '2026-12-10', recurrence: null, description: `Pendente ${amountCents}` })
    }
    renderizar(<FinanceiroLancamentos inicial={{ mes: '2026-12' }} hoje="2026-12-01" />)
    await screen.findByText('Pendente 30000', {}, CARREGAMENTO)

    expect(screen.queryByText(/3\.449,90/)).toBeNull()
    const card = screen.getByText('A pagar', { selector: '.stat-title' }).closest('.stat')!
    expect(card.textContent).toMatch(/R\$\s3\.149,90/)
    expect(card.textContent).toMatch(/a receber R\$\s300,00/)
  })
})

describe('Lançamentos: "+ Novo lançamento" abre sempre limpo (#329)', () => {
  const pdf = () => new File(['%PDF-1.4'], 'recibo.pdf', { type: 'application/pdf' })
  type Usuario = ReturnType<typeof userEvent.setup>

  async function abrirNovo(usuario: Usuario) {
    const botao = screen.getByRole<HTMLButtonElement>('button', { name: '+ Novo lançamento' })
    // O botão espera as referências do formulário.
    await waitFor(() => expect(botao.disabled).toBe(false))
    await usuario.click(botao)
    const dialogo = modal('Novo lançamento')
    expect(dialogo.open).toBe(true)

    return within(dialogo)
  }

  async function criar(usuario: Usuario, descricao: string, arquivo?: File) {
    const form = await abrirNovo(usuario)
    await usuario.type(form.getByLabelText('Descrição'), descricao)
    await usuario.type(form.getByLabelText('Valor'), '15050')
    if (arquivo) await usuario.upload(form.getByLabelText('Anexos'), arquivo)
    await usuario.click(form.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(modal('Novo lançamento').open).toBe(false), CARREGAMENTO)
  }

  it('depois de criar, o formulário reaberto vem sem descrição, valor, recorrência nem anexos', async () => {
    const usuario = userEvent.setup()
    await abrirTela()

    const form = await abrirNovo(usuario)
    await usuario.type(form.getByLabelText('Descrição'), 'Doação com recibo')
    await usuario.type(form.getByLabelText('Valor'), '15050')
    await usuario.click(form.getByLabelText('Transação recorrente'))
    await usuario.upload(form.getByLabelText('Anexos'), pdf())
    expect(form.getByText('recibo.pdf')).toBeTruthy()
    await usuario.click(form.getByRole('button', { name: 'Salvar' }))
    await screen.findByText('Lançamento criado.', {}, CARREGAMENTO)
    expect(anexos.enviados).toHaveLength(1)

    const reaberto = await abrirNovo(usuario)
    expect(reaberto.getByLabelText<HTMLInputElement>('Descrição').value).toBe('')
    expect(reaberto.getByLabelText<HTMLInputElement>('Valor').value).toBe('')
    expect(reaberto.getByLabelText<HTMLInputElement>('Data').value).toBe('2026-08-25')
    expect(reaberto.getByLabelText<HTMLInputElement>('Transação recorrente').checked).toBe(false)
    expect(reaberto.queryByLabelText('Frequência')).toBeNull()
    expect(reaberto.queryByText('recibo.pdf')).toBeNull()

    // Digitar começa do zero, e não emenda no valor anterior.
    await usuario.type(reaberto.getByLabelText('Valor'), '990')
    expect(reaberto.getByLabelText<HTMLInputElement>('Valor').value).toBe('9,90')
  })

  it('o anexo do lançamento anterior não é enviado de novo com o próximo', async () => {
    const usuario = userEvent.setup()
    await abrirTela()
    const existentes = new Set(db.transacoes.listar().map((linha) => linha.id))

    await criar(usuario, 'Primeiro, com anexo', pdf())
    await criar(usuario, 'Segundo, sem anexo')

    const criados = db.transacoes
      .listar()
      .filter((linha) => !existentes.has(linha.id))
      .sort((a, b) => a.id - b.id)
    expect(criados).toHaveLength(2)
    // Um upload só, e do primeiro: o segundo lançamento não leva o anexo da vez anterior.
    expect(anexos.enviados).toEqual([criados[0].id])
    expect(criados.map((linha) => linha.description)).toEqual(['Primeiro, com anexo', 'Segundo, sem anexo'])
  })

  it('fechar sem salvar também descarta o que foi digitado e os anexos escolhidos', async () => {
    const usuario = userEvent.setup()
    await abrirTela()

    const form = await abrirNovo(usuario)
    await usuario.type(form.getByLabelText('Descrição'), 'Rascunho')
    await usuario.upload(form.getByLabelText('Anexos'), pdf())
    await usuario.click(form.getByRole('button', { name: 'Cancelar' }))

    const reaberto = await abrirNovo(usuario)
    expect(reaberto.getByLabelText<HTMLInputElement>('Descrição').value).toBe('')
    expect(reaberto.queryByText('recibo.pdf')).toBeNull()
  })

  it('reabrir a edição descarta a alteração não salva, e "Novo" depois de editar vem vazio', async () => {
    const usuario = userEvent.setup()
    const linha = (await abrirTela()).closest('li')!
    const editar = within(linha).getByRole<HTMLButtonElement>('button', { name: 'Editar lançamento' })
    await waitFor(() => expect(editar.disabled).toBe(false))
    const descricao = () => within(modal('Editar lançamento')).getByLabelText<HTMLInputElement>('Descrição')

    await usuario.click(editar)
    expect(descricao().value).toBe('Contrato Dev — Sprint 14')
    await usuario.type(descricao(), ' (rascunho)')
    await usuario.click(within(modal('Editar lançamento')).getByRole('button', { name: 'Cancelar' }))

    await usuario.click(editar)
    expect(descricao().value).toBe('Contrato Dev — Sprint 14')
    await usuario.click(within(modal('Editar lançamento')).getByRole('button', { name: 'Cancelar' }))

    const novo = await abrirNovo(usuario)
    expect(novo.getByLabelText<HTMLInputElement>('Descrição').value).toBe('')
  })

  it('"Novo" no mês anterior sugere o primeiro dia daquele mês', async () => {
    const usuario = userEvent.setup()
    await abrirTela()

    await usuario.click(screen.getByRole('button', { name: 'Mês anterior' }))
    const form = await abrirNovo(usuario)

    expect(form.getByLabelText<HTMLInputElement>('Data').value).toBe('2026-07-01')
  })
})

describe('Lançamentos: o formulário não fecha no meio de um salvamento (#329)', () => {
  type Usuario = ReturnType<typeof userEvent.setup>

  /** Uma resposta presa até o teste soltar. */
  function segurar() {
    let soltar!: () => void
    const solta = new Promise<void>((resolver) => {
      soltar = resolver
    })
    // Se o teste falhar antes de soltar, a requisição presa não sobra para os próximos.
    onTestFinished(() => soltar())

    return { solta, soltar }
  }

  /** Nenhum jeito de fechar funciona: Cancelar, ✕, Esc, clique fora, nem o navegador fechando. */
  async function esperarTravado(usuario: Usuario, dialogo: HTMLDialogElement) {
    const ui = within(dialogo)
    expect(ui.getByRole<HTMLButtonElement>('button', { name: 'Cancelar' }).disabled).toBe(true)
    expect(ui.getAllByRole<HTMLButtonElement>('button', { name: '✕' })[0].disabled).toBe(true)

    const esc = new Event('cancel', { cancelable: true })
    dialogo.dispatchEvent(esc)
    expect(esc.defaultPrevented).toBe(true)

    await usuario.click(ui.getByRole('button', { name: 'fechar', hidden: true }))
    expect(dialogo.open).toBe(true)
    // Esc repetido no Chrome fecha mesmo com o `cancel` cancelado: o modal volta a abrir.
    dialogo.close()
    expect(dialogo.open).toBe(true)
  }

  it('ao criar, só fecha quando o lançamento termina de salvar, e uma vez só', async () => {
    const usuario = userEvent.setup()
    await abrirTela()
    const { solta, soltar } = segurar()
    servidor.use(
      // Sem resposta, segue para o handler do mock depois de soltar.
      http.post(rota('/transactions'), async () => {
        await solta
      }),
    )

    const botao = screen.getByRole<HTMLButtonElement>('button', { name: '+ Novo lançamento' })
    await waitFor(() => expect(botao.disabled).toBe(false))
    await usuario.click(botao)
    const dialogo = modal('Novo lançamento')
    await usuario.type(within(dialogo).getByLabelText('Descrição'), 'Doação lenta')
    await usuario.type(within(dialogo).getByLabelText('Valor'), '5000')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Salvar' }))

    await esperarTravado(usuario, dialogo)

    soltar()
    await screen.findByText('Lançamento criado.', {}, CARREGAMENTO)
    expect(dialogo.open).toBe(false)

    // O salvamento já terminou: o próximo formulário aberto fica aberto, e vazio.
    await usuario.click(botao)
    expect(dialogo.open).toBe(true)
    expect(within(dialogo).getByLabelText<HTMLInputElement>('Descrição').value).toBe('')
  })

  it('ao editar, não fecha enquanto um anexo sobe, e fecha depois', async () => {
    const usuario = userEvent.setup()
    const linha = (await abrirTela()).closest('li')!
    const { solta, soltar } = segurar()
    anexos.segurar = solta
    const editar = within(linha).getByRole<HTMLButtonElement>('button', { name: 'Editar lançamento' })
    await waitFor(() => expect(editar.disabled).toBe(false))
    await usuario.click(editar)
    const dialogo = modal('Editar lançamento')

    await usuario.upload(
      within(dialogo).getByLabelText('Anexos'),
      new File(['%PDF-1.4'], 'recibo.pdf', { type: 'application/pdf' }),
    )
    await within(dialogo).findByText('recibo.pdf')
    expect(anexos.enviados).toEqual([91])
    await esperarTravado(usuario, dialogo)

    soltar()
    const cancelar = within(dialogo).getByRole<HTMLButtonElement>('button', { name: 'Cancelar' })
    await waitFor(() => expect(cancelar.disabled).toBe(false))
    await usuario.click(cancelar)
    expect(dialogo.open).toBe(false)
  })

  it('o título não vira "Novo lançamento" enquanto a edição fecha', async () => {
    const usuario = userEvent.setup()
    const linha = (await abrirTela()).closest('li')!
    const editar = within(linha).getByRole<HTMLButtonElement>('button', { name: 'Editar lançamento' })
    await waitFor(() => expect(editar.disabled).toBe(false))
    await usuario.click(editar)
    const dialogo = modal('Editar lançamento')

    await usuario.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))

    expect(dialogo.open).toBe(false)
    expect(within(dialogo).getByRole('heading', { hidden: true }).textContent).toBe('Editar lançamento')
  })
})
