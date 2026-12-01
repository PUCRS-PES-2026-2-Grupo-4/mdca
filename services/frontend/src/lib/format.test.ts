import { describe, expect, it } from 'vitest'
import { dataHoraBrParaIso, formatarCnpj, formatarCpf, isoParaDataHoraBr, periodoDoMes } from './format.ts'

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

describe('formatarCnpj', () => {
  it('põe a máscara em 14 dígitos e deixa o resto como veio', () => {
    expect(formatarCnpj('12345678000199')).toBe('12.345.678/0001-99')
    expect(formatarCnpj('123')).toBe('123')
  })
})

describe('periodoDoMes', () => {
  it.each([
    ['2026-08', '2026-08-01', '2026-08-31'],
    ['2026-11', '2026-11-01', '2026-11-30'],
    ['2028-02', '2028-02-01', '2028-02-29'],
    ['2026-02', '2026-02-01', '2026-02-28'],
  ])('%s vai de %s a %s', (mes, inicio, fim) => {
    expect(periodoDoMes(mes)).toEqual({ inicio, fim })
  })
})
