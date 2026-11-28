// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { listarLancamentos } from '../../../api/services/financeiro/lancamentos/listar-lancamentos.ts'
import { db } from '../../../mocks/db.ts'
import { armarFalha } from '../../../mocks/falhas.ts'
import { renderizar } from '../../../test/dom.tsx'
import DetalheDoLancamento from './detalhe.tsx'

async function abrir(id: number, antes?: () => void) {
  const { lancamentos } = await listarLancamentos({ mes: '2026-08' })
  antes?.()
  const onClose = vi.fn()
  renderizar(
    <DetalheDoLancamento
      lancamento={lancamentos.find((item) => item.id === id)!}
      atualizadoEm={Date.now()}
      onClose={onClose}
    />,
  )

  return { onClose, dialogo: within(screen.getByRole('dialog')) }
}

describe('DetalheDoLancamento', () => {
  it('abre já com os campos e os anexos que vieram na lista', async () => {
    const { dialogo } = await abrir(90)

    expect(dialogo.queryByRole('status')).toBeNull()
    expect(dialogo.getByText('Doação mensal — Parceiro A')).toBeTruthy()
    expect(dialogo.getByText('+R$ 15.000,00')).toBeTruthy()
    expect(dialogo.getByText('20/08/2026')).toBeTruthy()
    expect(dialogo.getByText('Pago')).toBeTruthy()
    expect(dialogo.getByText('Mensal, sem data de fim')).toBeTruthy()
    expect(dialogo.getByRole('link', { name: 'comprovante-pix.png' }).querySelector('img')).toBeTruthy()
  })

  it.each([
    [{ mode: 'ocorrencias' as const, value: '1' }, 'Mensal, 1 ocorrência'],
    [{ mode: 'ocorrencias' as const, value: '6' }, 'Mensal, 6 ocorrências'],
    [{ mode: 'data' as const, value: '2026-12-31' }, 'Mensal, até 31/12/2026'],
  ])('mostra o fim da recorrência (%o)', async (end, texto) => {
    db.transacoes.atualizar(90, { recurrence: { frequency: 'mensal', end } })
    const { dialogo } = await abrir(90)

    expect(dialogo.getByText(texto)).toBeTruthy()
  })

  it('arquivo que não é imagem aparece com link para abrir', async () => {
    const { dialogo } = await abrir(91)

    const link = await dialogo.findByRole('link', { name: 'Abrir NF-2891.pdf' })
    expect(link.getAttribute('href')).toMatch(/^blob:/)
  })

  it('sem anexos, diz que não há', async () => {
    const { dialogo } = await abrir(87)

    expect(await dialogo.findByText('Nenhum anexo neste lançamento.')).toBeTruthy()
  })

  it('se a nova busca do detalhe falha, mostra o erro e tenta de novo', async () => {
    // Depois da busca da lista: `:id` também casaria com `/transactions/search`.
    const { dialogo } = await abrir(91, () =>
      armarFalha({ metodo: 'GET', caminho: '/transactions/:id', status: 500, vezes: 1 }),
    )

    expect(await dialogo.findByText('Não foi possível carregar o lançamento')).toBeTruthy()
    await userEvent.click(dialogo.getByRole('button', { name: 'Tentar de novo' }))

    expect(await dialogo.findByText('Contrato Dev — Sprint 14')).toBeTruthy()
  })

  it('só com o resumo, busca o detalhe e mostra o erro se ele não existe mais', async () => {
    const { lancamentos } = await listarLancamentos({ mes: '2026-08' })
    armarFalha({
      metodo: 'GET',
      caminho: '/transactions/:id',
      status: 404,
      mensagem: 'Lançamento não encontrado.',
      vezes: 1,
    })
    // Sem `atualizadoEm`: é o caminho da Visão geral e das Pendências, sem initialData.
    renderizar(<DetalheDoLancamento lancamento={lancamentos.find((item) => item.id === 91)!} onClose={vi.fn()} />)
    const dialogo = within(screen.getByRole('dialog'))

    expect(dialogo.getByRole('status', { name: 'Carregando o lançamento' })).toBeTruthy()
    const alerta = await dialogo.findByRole('alert')
    expect(within(alerta).getByText('Não foi possível carregar o lançamento')).toBeTruthy()
    expect(within(alerta).getByText('Lançamento não encontrado.')).toBeTruthy()
    expect(dialogo.queryByText('Contrato Dev — Sprint 14')).toBeNull()
  })

  it('fecha pelo botão ✕ e pelo evento close do dialog (o do Esc; o jsdom não implementa a tecla)', async () => {
    const { onClose, dialogo } = await abrir(91)

    await userEvent.click(dialogo.getAllByRole('button', { name: '✕' })[0])
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent(screen.getByRole('dialog'), new Event('close'))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
