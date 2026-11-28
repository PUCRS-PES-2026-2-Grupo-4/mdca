// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CARREGAMENTO, renderizar } from '../../../test/dom.tsx'
import { VisaoGeral } from './index.tsx'

// A tela só usa o roteador para os links "Ver todos" e o clique nos gráficos: aqui basta um <a>.
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, className }: { children: ReactNode; className?: string }) => (
    <a href="#" className={className}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))

function detalhe(): HTMLDialogElement {
  return screen.getByRole('heading', { name: 'Detalhes do lançamento', hidden: true }).closest('dialog')!
}

describe('Visão geral: detalhe ao clicar num lançamento', () => {
  it('o clique em "Últimos lançamentos" abre o detalhe, que busca os anexos', async () => {
    const usuario = userEvent.setup()
    renderizar(<VisaoGeral hoje="2026-08-25" />)
    const ultimos = within(await screen.findByLabelText('Últimos lançamentos', {}, CARREGAMENTO))
    const linha = ultimos.getByRole('button', { name: 'Contrato Dev — Sprint 14' })
    expect(linha.getAttribute('aria-haspopup')).toBe('dialog')

    await usuario.click(linha)

    expect(detalhe().open).toBe(true)
    // O resumo não traz os anexos: o detalhe carrega e depois mostra.
    expect(within(detalhe()).getByLabelText('Carregando o lançamento')).toBeTruthy()
    expect(await within(detalhe()).findByRole('link', { name: 'Abrir NF-2891.pdf' })).toBeTruthy()
  })

  it('Enter num item de "Próximos vencimentos" abre o detalhe', async () => {
    const usuario = userEvent.setup()
    renderizar(<VisaoGeral hoje="2026-08-25" />)
    const vencimentos = within(await screen.findByLabelText('Próximos vencimentos', {}, CARREGAMENTO))
    vencimentos.getByRole('button', { name: 'Folha de pagamento — Agosto' }).focus()

    await usuario.keyboard('{Enter}')

    expect(detalhe().open).toBe(true)
    expect(await within(detalhe()).findByText('Mensal, sem data de fim')).toBeTruthy()
  })
})
