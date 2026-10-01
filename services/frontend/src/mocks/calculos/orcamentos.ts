import type { LinhaOrcamento, LinhaTransacao } from '../semente.ts'
import { somar } from './saldos.ts'

/**
 * Janela do orçamento em torno do mês de referência (aaaa-mm): o próprio mês, o
 * semestre ou o ano civil que o contém. Devolve as datas ISO de início e fim.
 */
export function janelaDoOrcamento(periodo: LinhaOrcamento['period'], mes: string): { de: string; ate: string } {
  const [ano, numeroDoMes] = mes.split('-').map(Number)
  if (periodo === 'Anual') return { de: `${ano}-01-01`, ate: `${ano}-12-31` }
  if (periodo === 'Semestral') {
    return numeroDoMes <= 6 ? { de: `${ano}-01-01`, ate: `${ano}-06-30` } : { de: `${ano}-07-01`, ate: `${ano}-12-31` }
  }

  return { de: `${mes}-01`, ate: `${mes}-31` }
}

export type UsoDoOrcamento = {
  /** Despesas pagas do projeto na janela. */
  realizedCents: number
  /** Despesas ainda pendentes na janela: saídas e planejados. */
  plannedCents: number
  /** Receitas pagas do projeto na janela. */
  incomeCents: number
}

/** Quanto do orçamento foi usado, a partir das transações do projeto na janela dele. */
export function calcularUsoDoOrcamento(
  orcamento: LinhaOrcamento,
  transacoes: LinhaTransacao[],
  mes: string,
): UsoDoOrcamento {
  const { de, ate } = janelaDoOrcamento(orcamento.period, mes)
  const doProjeto = transacoes.filter(
    (linha) => linha.projectId === orcamento.projectId && linha.date >= de && linha.date <= ate,
  )
  const pagas = doProjeto.filter((linha) => linha.status === 'pago')

  return {
    realizedCents: somar(pagas.filter((linha) => linha.type === 'saida')),
    plannedCents: somar(doProjeto.filter((linha) => linha.status === 'pendente' && linha.type !== 'entrada')),
    incomeCents: somar(pagas.filter((linha) => linha.type === 'entrada')),
  }
}
