import { somarDias } from './datas.ts'

/** O que o calendário precisa saber de cada pendência, já com os nomes resolvidos. */
export type PendenciaDoCalendario = {
  id: number
  description: string
  type: 'entrada' | 'saida' | 'planejado'
  amountCents: number
  date: string
  projectName: string
  categoryName: string
}

const LIMITE_DA_LINHA = 75

/** Texto de um campo: vírgula, ponto e vírgula, barra e quebra de linha são escapados (RFC 5545, 3.3.11). */
function escapar(texto: string): string {
  return texto.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Linhas longas continuam na seguinte, que começa com um espaço (RFC 5545, 3.1). */
function dobrar(linha: string): string {
  const partes: string[] = []
  let resto = linha
  while (resto.length > LIMITE_DA_LINHA) {
    partes.push(resto.slice(0, LIMITE_DA_LINHA))
    resto = ` ${resto.slice(LIMITE_DA_LINHA)}`
  }

  return [...partes, resto].join('\r\n')
}

function dataDoCalendario(iso: string): string {
  return iso.replaceAll('-', '')
}

function reais(centavos: number): string {
  return `R$ ${(centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
}

/**
 * Calendário iCalendar (contrato 2.4) com um evento de dia inteiro por pendência, no
 * vencimento dela. `hoje` entra só no carimbo dos eventos.
 */
export function gerarCalendario(pendencias: PendenciaDoCalendario[], hoje: string): string {
  const carimbo = `${dataDoCalendario(hoje)}T000000Z`
  const eventos = pendencias.flatMap((pendencia) => [
    'BEGIN:VEVENT',
    `UID:pendencia-${pendencia.id}-${dataDoCalendario(pendencia.date)}@mdca`,
    `DTSTAMP:${carimbo}`,
    `DTSTART;VALUE=DATE:${dataDoCalendario(pendencia.date)}`,
    // Em evento de dia inteiro o fim é exclusivo: o dia seguinte.
    `DTEND;VALUE=DATE:${dataDoCalendario(somarDias(pendencia.date, 1))}`,
    `SUMMARY:${escapar(
      `${pendencia.type === 'entrada' ? 'A receber' : 'A pagar'}: ${pendencia.description} (${reais(pendencia.amountCents)})`,
    )}`,
    `DESCRIPTION:${escapar(`${pendencia.projectName} · ${pendencia.categoryName}`)}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
  ])

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MDCA//Financeiro//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Pendências financeiras',
    ...eventos,
    'END:VCALENDAR',
    '',
  ]
    .map(dobrar)
    .join('\r\n')
}
