const MOEDA_PADRAO = 'BRL'
const LOCALE_PADRAO = 'pt-BR'

/** Formata um número como moeda. Ex.: 1500 -> "R$ 1.500,00". */
export function formatarMoeda(valor: number, locale = LOCALE_PADRAO, currency = MOEDA_PADRAO): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(valor)
}

/** Formata um número sem o símbolo da moeda. Ex.: 1500 -> "1.500,00". */
export function formatarNumero(valor: number, locale = LOCALE_PADRAO): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(valor)
}

/** Símbolo da moeda no locale informado. Ex.: "R$". */
export function simboloDaMoeda(locale = LOCALE_PADRAO, currency = MOEDA_PADRAO): string {
  const parte = new Intl.NumberFormat(locale, { style: 'currency', currency })
    .formatToParts(0)
    .find((p) => p.type === 'currency')

  return parte?.value ?? currency
}

/** Converte uma data ISO (yyyy-mm-dd) para o formato brasileiro (dd/mm/aaaa). */
export function isoParaBR(iso: string): string {
  if (!iso) return ''
  const [ano, mes, dia] = iso.split('-')
  if (!ano || !mes || !dia) return iso

  return `${dia}/${mes}/${ano}`
}

/** Converte uma data brasileira (dd/mm/aaaa) para ISO (yyyy-mm-dd). */
export function brParaIso(data: string): string {
  if (!data) return ''
  const [dia, mes, ano] = data.split('/')
  if (!ano || !mes || !dia) return data

  return `${ano}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`
}

/** Nome do mês e ano de uma data ISO. Ex.: "2026-08-25" -> "Agosto 2026". */
export function mesPorExtenso(iso: string, locale = LOCALE_PADRAO): string {
  const data = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(data.getTime())) return ''
  const texto = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(data)

  return texto.charAt(0).toUpperCase() + texto.slice(1).replace(' de ', ' ')
}

/** Mês (aaaa-mm) de uma data ISO. */
export function mesDaData(iso: string): string {
  return iso.slice(0, 7)
}

/** Soma meses a um mês ISO (aaaa-mm), virando o ano quando precisa. */
export function somarMeses(mes: string, passo: number): string {
  const [ano, mesNumero] = mes.split('-').map(Number)
  const data = new Date(ano, mesNumero - 1 + passo, 1)

  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`
}

/** Nome do mês e ano a partir de um mês ISO. Ex.: "2026-08" -> "Agosto 2026". */
export function mesPorExtensoDoMes(mes: string, locale = LOCALE_PADRAO): string {
  return mesPorExtenso(`${mes}-01`, locale)
}
