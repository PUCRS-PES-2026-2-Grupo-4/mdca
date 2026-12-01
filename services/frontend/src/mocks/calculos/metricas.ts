import type { LinhaTransacao } from '../semente.ts'

export type Metricas = {
  /** Entradas pagas. */
  incomeCents: number
  /** Saídas pagas. */
  expensesCents: number
  /** Entradas pagas menos saídas pagas. */
  balanceCents: number
  /** Entradas pendentes. */
  receivableCents: number
  /** Saídas e planejados pendentes. */
  payableCents: number
}

function somar(linhas: LinhaTransacao[]): number {
  return linhas.reduce((total, linha) => total + linha.amountCents, 0)
}

/** Métricas dos cards de Lançamentos, sobre o conjunto que a busca devolveu. */
export function calcularMetricas(linhas: LinhaTransacao[]): Metricas {
  const pagas = linhas.filter((linha) => linha.status === 'pago')
  const incomeCents = somar(pagas.filter((linha) => linha.type === 'entrada'))
  const expensesCents = somar(pagas.filter((linha) => linha.type === 'saida'))
  const pendentes = linhas.filter((linha) => linha.status === 'pendente')

  return {
    incomeCents,
    expensesCents,
    balanceCents: incomeCents - expensesCents,
    receivableCents: somar(pendentes.filter((linha) => linha.type === 'entrada')),
    payableCents: somar(pendentes.filter((linha) => linha.type !== 'entrada')),
  }
}
