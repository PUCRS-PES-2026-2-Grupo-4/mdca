// @vitest-environment jsdom
import { screen } from '@testing-library/react'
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
