import { describe, expect, it } from 'vitest'
import { gerarCalendario, type PendenciaDoCalendario } from './ics.ts'

const oficina: PendenciaDoCalendario = {
  id: 78,
  description: 'Oficina de teatro — Materiais',
  type: 'planejado',
  amountCents: 180_000,
  date: '2026-08-26',
  projectName: 'Saúde em Movimento',
  categoryName: 'Material',
}

const linhas = (calendario: string) => calendario.split('\r\n')

describe('calendário das pendências (.ics)', () => {
  it('sem pendências ainda é um calendário válido', () => {
    const calendario = gerarCalendario([], '2026-08-25')

    expect(linhas(calendario)[0]).toBe('BEGIN:VCALENDAR')
    expect(calendario).toContain('VERSION:2.0')
    expect(calendario).toContain('PRODID:')
    expect(calendario).not.toContain('BEGIN:VEVENT')
    expect(calendario.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })

  it('um evento de dia inteiro por pendência, no vencimento', () => {
    const calendario = gerarCalendario([oficina], '2026-08-25')

    expect(linhas(calendario)).toEqual(
      expect.arrayContaining([
        'BEGIN:VEVENT',
        'UID:pendencia-78-20260826@mdca',
        'DTSTAMP:20260825T000000Z',
        'DTSTART;VALUE=DATE:20260826',
        'DTEND;VALUE=DATE:20260827',
        'DESCRIPTION:Saúde em Movimento · Material',
        'END:VEVENT',
      ]),
    )
  })

  it('o título diz se é a pagar ou a receber, com o valor; vírgula é escapada', () => {
    const aPagar = gerarCalendario([oficina], '2026-08-25').replace(/\r\n /g, '')
    const aReceber = gerarCalendario([{ ...oficina, type: 'entrada', description: 'Doação; parcela 1' }], '2026-08-25')

    expect(aPagar).toMatch(/SUMMARY:A pagar: Oficina de teatro — Materiais \(R\$\s1\.800\\,00\)/)
    expect(aReceber.replace(/\r\n /g, '')).toMatch(/SUMMARY:A receber: Doação\\; parcela 1 \(R\$\s1\.800\\,00\)/)
  })

  it('o fim do evento vira o mês', () => {
    expect(gerarCalendario([{ ...oficina, date: '2026-08-31' }], '2026-08-25')).toContain('DTEND;VALUE=DATE:20260901')
  })

  it('nenhuma linha passa de 75 caracteres; a continuação começa com espaço', () => {
    const longa = { ...oficina, description: 'Compra de materiais para a oficina de teatro do segundo semestre, turma da tarde' }
    const calendario = gerarCalendario([longa], '2026-08-25')

    expect(linhas(calendario).every((linha) => linha.length <= 75)).toBe(true)
    expect(calendario.replace(/\r\n /g, '')).toContain('turma da tarde (R$')
  })
})
