// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import '../../../test/dom.tsx'
import type { Parceiro } from '../../../api/services/financeiro/parceiros/types.ts'
import { PainelParceiro } from './painel-parceiro.tsx'

const PARCEIRO: Parceiro = {
  id: 1,
  nome: 'Instituto Aurora',
  recorrente: false,
  tipo: 'Empresa',
  total: 'R$ 5.000,00',
  contribuicoes: 1,
  ultima: '01/12/2026',
  projetos: 'Horta',
  email: '',
  telefone: '',
  contribuicoesPorMes: [
    { mes: 'out.', valor: 0 },
    { mes: 'nov.', valor: 0 },
    { mes: 'dez.', valor: 5000 },
  ],
  historico: [],
}

describe('Parceiros: gráfico "Contribuições por mês"', () => {
  it('a barra do mês com contribuição ocupa a altura do gráfico; meses vazios ficam no mínimo', () => {
    render(<PainelParceiro parceiro={PARCEIRO} onFechar={() => {}} onNovaContribuicao={() => {}} />)

    const dezembro = screen.getByTitle(/^dez\./)
    const novembro = screen.getByTitle(/^nov\./)
    expect(dezembro.style.height).toBe('100%')
    expect(novembro.style.height).toBe('0%')
    // O jsdom não calcula layout: o que garante que o % vira altura é a barra estar numa
    // trilha de altura definida. Num item flex sem altura, o % vira auto e só o minHeight vale.
    expect(dezembro.parentElement!.className).toMatch(/\bh-20\b/)
  })
})
