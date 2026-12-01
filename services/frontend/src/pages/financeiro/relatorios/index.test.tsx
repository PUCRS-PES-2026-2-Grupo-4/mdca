// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mesPorExtensoDoMes } from '../../../lib/format.ts'
import { definirHoje } from '../../../mocks/relogio.ts'
import { CARREGAMENTO, renderizar } from '../../../test/dom.tsx'
import FinanceiroRelatorios from './index.tsx'

const campo = (rotulo: string) => screen.getByLabelText<HTMLInputElement>(rotulo)

describe('Relatórios: período inicial', () => {
  it('abre no mês de hoje segundo o backend', async () => {
    definirHoje('2026-11-30')
    renderizar(<FinanceiroRelatorios />)

    await screen.findByLabelText('De', {}, CARREGAMENTO)
    expect(screen.getByText(mesPorExtensoDoMes('2026-11'))).toBeTruthy()
    expect(campo('De').value).toBe('01/11/2026')
    expect(campo('Até').value).toBe('30/11/2026')
  })

  it('vai até o último dia do mês, inclusive em fevereiro de ano bissexto', async () => {
    definirHoje('2028-02-10')
    renderizar(<FinanceiroRelatorios />)

    await screen.findByLabelText('De', {}, CARREGAMENTO)
    expect(campo('De').value).toBe('01/02/2028')
    expect(campo('Até').value).toBe('29/02/2028')
  })
})

describe('Relatórios: prévia', () => {
  // Regressão: o cabeçalho somava entradas e saídas num "total" sem sinal.
  it('mostra entradas e saídas separadas, com planejado nas saídas', async () => {
    renderizar(<FinanceiroRelatorios />)

    await userEvent.click(await screen.findByRole('button', { name: 'Pendente' }, CARREGAMENTO))
    await userEvent.click(screen.getByRole('button', { name: 'Próximo →' }))
    await userEvent.click(screen.getByRole('button', { name: 'Próximo →' }))

    // Agosto/2026, pago + pendente: entradas 91.200 + 8.000; saídas 45.890 + 32.000 + planejados 10.600.
    const cabecalho = await screen.findByRole('heading', { name: /^Prévia/ }, CARREGAMENTO)
    expect(cabecalho.textContent).toMatch(/^Prévia \(5 de 14 lançamentos · entradas R\$\s99\.200,00 · saídas R\$\s88\.490,00\)$/)
  })
})
