// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { db } from '../../../mocks/db.ts'
import { definirHoje } from '../../../mocks/relogio.ts'
import type { LinhaTransacao } from '../../../mocks/semente.ts'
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

/**
 * Dezembro de 2026, caso real: pendentes −99,90, −800 (planejado), +300 (entrada), −2000 e
 * −250; um pago em 01/12 e outro em novembro. Hoje é 01/12/2026, no mock e na tela.
 */
function semearDezembro() {
  definirHoje('2026-12-01')
  const [modelo] = db.transacoes.listar()
  const inserir = (dados: Pick<LinhaTransacao, 'description' | 'type' | 'status' | 'amountCents' | 'date' | 'projectId'>) =>
    db.transacoes.inserir({ ...modelo, accountId: dados.projectId === 1 ? 2 : 1, partnerId: null, recurrence: null, cancelReason: null, ...dados })

  inserir({ description: 'Internet', type: 'saida', status: 'pendente', amountCents: 9_990, date: '2026-12-05', projectId: 1 })
  inserir({ description: 'Material planejado', type: 'planejado', status: 'pendente', amountCents: 80_000, date: '2026-12-10', projectId: 1 })
  inserir({ description: 'Doação prometida', type: 'entrada', status: 'pendente', amountCents: 30_000, date: '2026-12-15', projectId: 1 })
  inserir({ description: 'Folha de dezembro', type: 'saida', status: 'pendente', amountCents: 200_000, date: '2026-12-20', projectId: 5 })
  inserir({ description: 'Lanche', type: 'saida', status: 'pendente', amountCents: 25_000, date: '2026-12-28', projectId: 1 })
  inserir({ description: 'Doação de dezembro', type: 'entrada', status: 'pago', amountCents: 100_000, date: '2026-12-01', projectId: 1 })
  inserir({ description: 'Conta de luz de novembro', type: 'saida', status: 'pago', amountCents: 12_000, date: '2026-11-28', projectId: 1 })
}

describe('Visão geral: dezembro de 2026', () => {
  it('a receber e a pagar não se somam: card e coluna "A pagar", com o a receber à parte', async () => {
    semearDezembro()
    renderizar(<VisaoGeral hoje="2026-12-01" />)
    await screen.findByText('Doação de dezembro', {}, CARREGAMENTO)

    expect(screen.queryByText(/3\.449,90/)).toBeNull()
    expect(screen.queryByText(/1\.449,90/)).toBeNull()
    const card = screen.getByText('A pagar', { selector: '.stat-title' }).closest('.stat')!
    expect(card.textContent).toMatch(/R\$\s3\.149,90/)
    expect(card.textContent).toMatch(/a receber R\$\s300,00/)

    const reforco = within(screen.getByText('Reforço Escolar', { selector: 'td span' }).closest('tr')!)
    expect(reforco.getByText(/1\.149,90/)).toBeTruthy()
    expect(reforco.getByText(/300,00/)).toBeTruthy()
  })

  it('em novembro, "Últimos lançamentos" lista só novembro; vencimentos e projeção dizem que partem de hoje', async () => {
    semearDezembro()
    const usuario = userEvent.setup()
    renderizar(<VisaoGeral hoje="2026-12-01" />)
    await screen.findByText('Doação de dezembro', {}, CARREGAMENTO)

    await usuario.click(screen.getByRole('button', { name: 'Mês anterior' }))

    // A lista é remontada ao trocar de mês: busca de novo a cada tentativa.
    await waitFor(() => {
      const ultimos = within(screen.getByLabelText('Últimos lançamentos'))
      expect(ultimos.getByText('Conta de luz de novembro')).toBeTruthy()
      expect(ultimos.queryByText('Doação de dezembro')).toBeNull()
    })
    expect(screen.getByText('Em aberto hoje (01/12/2026), de qualquer mês')).toBeTruthy()
    expect(screen.getByText('A partir de hoje (01/12/2026)')).toBeTruthy()
  })
})
