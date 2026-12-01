// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import '../../../../../test/dom.tsx'
import { BudgetCard } from './index.tsx'

describe('Orçamento: valores do card com duas casas decimais', () => {
  it('mostra "R$ 1.149,90" e "R$ 2.000,00", com o sinal das receitas, despesas e saldo', () => {
    render(
      <BudgetCard
        title="Horta"
        budgetAmount={2000}
        period="Mensal"
        realizedAmount={1149.9}
        plannedAmount={0}
        availableAmount={46850}
        revenues={5000}
        expenses={1200}
        balance={-1200}
      />,
    )

    // O Testing Library troca o espaço não separável do Intl por espaço comum.
    expect(screen.getByText('Orçamento fixo: R$ 2.000,00 · Mensal')).toBeTruthy()
    expect(screen.getByText('R$ 1.149,90')).toBeTruthy()
    expect(screen.getByText('R$ 46.850,00')).toBeTruthy()
    expect(screen.getByText('+R$ 5.000,00')).toBeTruthy()
    expect(screen.getAllByText('-R$ 1.200,00')).toHaveLength(2)
  })
})
