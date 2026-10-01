import { describe, expect, it } from 'vitest'
import { paraDataIso, paraDecimal, paraNumero } from './adaptadores.ts'

describe('adaptadores do financeiro', () => {
  it('converte o dinheiro da API para número', () => {
    expect(paraNumero('1500.50')).toBe(1500.5)
    expect(paraNumero('0.00')).toBe(0)
    expect(paraNumero('-7000.00')).toBe(-7000)
    expect(paraNumero('')).toBe(0)
    expect(paraNumero('abc')).toBe(0)
  })

  it('converte número para o dinheiro da API, sempre com duas casas', () => {
    expect(paraDecimal(1500.5)).toBe('1500.50')
    expect(paraDecimal(1000)).toBe('1000.00')
    expect(paraDecimal(0.1 + 0.2)).toBe('0.30')
  })

  it('aceita data no formato do contrato e em RFC 3339', () => {
    expect(paraDataIso('2026-08-25')).toBe('2026-08-25')
    expect(paraDataIso('2026-08-25T00:00:00Z')).toBe('2026-08-25')
  })
})
