import type { LinhaTransacao } from '../semente.ts'
import { somarDias } from './datas.ts'
import { proximasOcorrencias, ultimaDeCadaSerie } from './recorrencias.ts'

export function somar(linhas: LinhaTransacao[]): number {
  return linhas.reduce((total, linha) => total + linha.amountCents, 0)
}

/** Entrada soma; saída e planejado (despesa prevista) subtraem. */
export function comSinal(linha: LinhaTransacao): number {
  return linha.type === 'entrada' ? linha.amountCents : -linha.amountCents
}

export function somarComSinal(linhas: LinhaTransacao[]): number {
  return linhas.reduce((total, linha) => total + comSinal(linha), 0)
}

/** Saldo do que já foi pago, em todos os meses. */
export function saldoPago(linhas: LinhaTransacao[]): number {
  return somarComSinal(linhas.filter((linha) => linha.status === 'pago'))
}

/**
 * Saldo projetado para daqui a `dias`: o saldo pago, mais todos os pendentes que vencem
 * até lá, mais as próximas ocorrências das recorrências no intervalo. Pendente já
 * vencido entra: a dívida continua devida e não some dos marcos seguintes.
 */
export function saldoProjetado(linhas: LinhaTransacao[], hoje: string, dias: number): number {
  const ativas = linhas.filter((linha) => linha.status !== 'cancelado')
  const fim = somarDias(hoje, dias)
  const pendentesNaJanela = ativas.filter((linha) => linha.status === 'pendente' && linha.date <= fim)
  const recorrencias = ultimaDeCadaSerie(ativas).reduce(
    (total, linha) => total + proximasOcorrencias(linha, hoje, fim).length * comSinal(linha),
    0,
  )

  return saldoPago(ativas) + somarComSinal(pendentesNaJanela) + recorrencias
}
