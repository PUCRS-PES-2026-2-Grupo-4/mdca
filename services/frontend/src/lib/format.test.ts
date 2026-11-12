import { describe, expect, it } from 'vitest'
import { dataHoraBrParaIso, formatarCpf, isoParaDataHoraBr } from './format.ts'

describe('dataHoraBrParaIso / isoParaDataHoraBr', () => {
  it('converte a hora local para UTC e volta', () => {
    const iso = dataHoraBrParaIso('05/10/2026 14:00')

    expect(iso).toBe(new Date(2026, 9, 5, 14, 0).toISOString())
    expect(isoParaDataHoraBr(iso)).toBe('05/10/2026 14:00')
  })

  it('rejeita texto fora do formato e datas que não existem', () => {
    expect(dataHoraBrParaIso('2026-10-05 14:00')).toBe('')
    expect(dataHoraBrParaIso('05/10/2026')).toBe('')
    expect(dataHoraBrParaIso('31/02/2026 10:00')).toBe('')
    expect(dataHoraBrParaIso('05/10/2026 25:00')).toBe('')
  })
})

describe('formatarCpf', () => {
  it('põe a máscara em 11 dígitos e deixa o resto como veio', () => {
    expect(formatarCpf('11122233344')).toBe('111.222.333-44')
    expect(formatarCpf('123')).toBe('123')
  })
})
