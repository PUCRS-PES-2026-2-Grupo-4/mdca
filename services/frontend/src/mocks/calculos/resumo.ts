import type { LinhaOrcamento, LinhaReferencia, LinhaTransacao } from '../semente.ts'
import { calcularUsoDoOrcamento } from './orcamentos.ts'
import { ultimaDeCadaSerie } from './recorrencias.ts'
import { saldoProjetado, somar } from './saldos.ts'

const DIAS_DA_PROJECAO = 30
const ITENS_NAS_LISTAS_CURTAS = 3

export type FatiaDaCategoria = { categoryId: number; amountCents: number }
export type ResultadoDoProjeto = {
  projectId: number
  incomeCents: number
  expensesCents: number
  receivableCents: number
  payableCents: number
}

export type Resumo = {
  incomeCents: number
  expensesCents: number
  /** Entradas pendentes do mês. */
  receivableCents: number
  /** Saídas e planejados pendentes do mês. */
  payableCents: number
  projectedBalance30dCents: number
  latest: LinhaTransacao[]
  activeRecurringCount: number
  upcoming: LinhaTransacao[]
  budgetUsage: { projectId: number; totalCents: number; spentCents: number }[]
  expensesByCategory: FatiaDaCategoria[]
  incomeByCategory: FatiaDaCategoria[]
  byProject: ResultadoDoProjeto[]
}

function porCategoria(linhas: LinhaTransacao[]): FatiaDaCategoria[] {
  const valores = new Map<number, number>()
  for (const linha of linhas) valores.set(linha.categoryId, (valores.get(linha.categoryId) ?? 0) + linha.amountCents)

  return [...valores.entries()]
    .map(([categoryId, amountCents]) => ({ categoryId, amountCents }))
    .sort((a, b) => b.amountCents - a.amountCents)
}

type Dados = { transacoes: LinhaTransacao[]; orcamentos: LinhaOrcamento[]; projetos: LinhaReferencia[] }

/** Os números da Visão geral (contrato 1.1) para o mês `mes`, vistos a partir de `hoje`. */
export function calcularResumo({ transacoes, orcamentos, projetos }: Dados, mes: string, hoje: string): Resumo {
  const ativas = transacoes.filter((linha) => linha.status !== 'cancelado')
  const pagas = ativas.filter((linha) => linha.status === 'pago')
  const pendentes = ativas.filter((linha) => linha.status === 'pendente')

  const doMes = (linha: LinhaTransacao) => linha.date.startsWith(mes)
  const entradasDoMes = pagas.filter((linha) => doMes(linha) && linha.type === 'entrada')
  const saidasDoMes = pagas.filter((linha) => doMes(linha) && linha.type === 'saida')
  const aReceberDoMes = pendentes.filter((linha) => doMes(linha) && linha.type === 'entrada')
  const aPagarDoMes = pendentes.filter((linha) => doMes(linha) && linha.type !== 'entrada')

  const byProject = projetos
    .map((projeto) => {
      const doProjeto = (linha: LinhaTransacao) => linha.projectId === projeto.id

      return {
        projectId: projeto.id,
        incomeCents: somar(entradasDoMes.filter(doProjeto)),
        expensesCents: somar(saidasDoMes.filter(doProjeto)),
        receivableCents: somar(aReceberDoMes.filter(doProjeto)),
        payableCents: somar(aPagarDoMes.filter(doProjeto)),
      }
    })
    .filter((linha) => linha.incomeCents || linha.expensesCents || linha.receivableCents || linha.payableCents)

  return {
    incomeCents: somar(entradasDoMes),
    expensesCents: somar(saidasDoMes),
    receivableCents: somar(aReceberDoMes),
    payableCents: somar(aPagarDoMes),
    projectedBalance30dCents: saldoProjetado(transacoes, hoje, DIAS_DA_PROJECAO),
    // Só o que já foi pago no mês até hoje (#293): pendentes, atrasados ou não, ficam em "próximos vencimentos".
    latest: pagas
      .filter((linha) => doMes(linha) && linha.date <= hoje)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
      .slice(0, ITENS_NAS_LISTAS_CURTAS),
    activeRecurringCount: ultimaDeCadaSerie(ativas).length,
    upcoming: [...pendentes]
      .sort((a, b) => a.date.localeCompare(b.date) || b.id - a.id)
      .slice(0, ITENS_NAS_LISTAS_CURTAS),
    budgetUsage: orcamentos.map((orcamento) => ({
      projectId: orcamento.projectId,
      totalCents: orcamento.amountCents,
      spentCents: calcularUsoDoOrcamento(orcamento, transacoes, mes).realizedCents,
    })),
    expensesByCategory: porCategoria(saidasDoMes),
    incomeByCategory: porCategoria(entradasDoMes),
    byProject,
  }
}
