import type { LinhaTransacao } from '../semente.ts'

export type Metricas = {
  /** Entradas pagas. */
  incomeCents: number
  /** Saídas pagas. */
  expensesCents: number
  /** Entradas pagas menos saídas pagas. */
  balanceCents: number
  /** Soma dos pendentes, de qualquer tipo. */
  pendingCents: number
}

function somar(linhas: LinhaTransacao[]): number {
  return linhas.reduce((total, linha) => total + linha.amountCents, 0)
}

/** Métricas dos cards de Lançamentos, sobre o conjunto que a busca devolveu. */
export function calcularMetricas(linhas: LinhaTransacao[]): Metricas {
  const pagas = linhas.filter((linha) => linha.status === 'pago')
  const incomeCents = somar(pagas.filter((linha) => linha.type === 'entrada'))
  const expensesCents = somar(pagas.filter((linha) => linha.type === 'saida'))

  return {
    incomeCents,
    expensesCents,
    balanceCents: incomeCents - expensesCents,
    pendingCents: somar(linhas.filter((linha) => linha.status === 'pendente')),
  }
}
