import { delay, http, HttpResponse } from 'msw'
import type { VisaoGeralResponseDto } from '../../api/services/financeiro/contrato.ts'
import { calcularResumo } from '../calculos/resumo.ts'
import { db } from '../db.ts'
import { hoje } from '../relogio.ts'
import { dinheiro, paraTransactionSummary } from '../serializar.ts'
import { erro, rota } from './rota.ts'

/** Porcentagem com uma casa, como no contrato (`76.9`). */
function porcentagem(parte: number, todo: number): number {
  return todo ? Math.round((parte / todo) * 1000) / 10 : 0
}

function nomeDe(linhas: { id: number; name: string }[], id: number): string {
  return linhas.find((linha) => linha.id === id)?.name ?? ''
}

export const paginas = [
  // Contrato 1.1: uma chamada devolve tudo o que a Visão geral mostra.
  http.get(rota('/pages/visao-geral'), async ({ request }) => {
    await delay()

    const mes = new URL(request.url).searchParams.get('month') ?? hoje().slice(0, 7)
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return erro(400, `month inválido: "${mes}". Use yyyy-mm.`)

    const categorias = db.categorias.listar()
    const projetos = db.projetos.listar()
    const resumo = calcularResumo(
      { transacoes: db.transacoes.listar(), orcamentos: db.orcamentos.listar(), projetos },
      mes,
      hoje(),
    )

    const fatias = (itens: typeof resumo.expensesByCategory, total: number) =>
      itens.map((fatia) => ({
        categoryId: fatia.categoryId,
        categoryName: nomeDe(categorias, fatia.categoryId),
        amount: dinheiro(fatia.amountCents),
        pct: porcentagem(fatia.amountCents, total),
      }))
    const total = resumo.byProject.reduce(
      (soma, linha) => ({
        income: soma.income + linha.incomeCents,
        expenses: soma.expenses + linha.expensesCents,
        receivable: soma.receivable + linha.receivableCents,
        payable: soma.payable + linha.payableCents,
      }),
      { income: 0, expenses: 0, receivable: 0, payable: 0 },
    )

    const resposta: VisaoGeralResponseDto = {
      month: mes,
      result: {
        income: dinheiro(resumo.incomeCents),
        expenses: dinheiro(resumo.expensesCents),
        balance: dinheiro(resumo.incomeCents - resumo.expensesCents),
        receivable: dinheiro(resumo.receivableCents),
        payable: dinheiro(resumo.payableCents),
        projectedBalance30d: dinheiro(resumo.projectedBalance30dCents),
      },
      latestTransactions: resumo.latest.map(paraTransactionSummary),
      activeRecurringCount: resumo.activeRecurringCount,
      upcomingDue: resumo.upcoming.map(paraTransactionSummary),
      budgetUsage: resumo.budgetUsage.map((uso) => ({
        projectId: uso.projectId,
        projectName: nomeDe(projetos, uso.projectId),
        total: dinheiro(uso.totalCents),
        spent: dinheiro(uso.spentCents),
        pct: porcentagem(uso.spentCents, uso.totalCents),
      })),
      expensesByCategory: fatias(resumo.expensesByCategory, resumo.expensesCents),
      incomeByCategory: fatias(resumo.incomeByCategory, resumo.incomeCents),
      byProject: resumo.byProject.map((linha) => ({
        projectId: linha.projectId,
        projectName: nomeDe(projetos, linha.projectId),
        income: dinheiro(linha.incomeCents),
        expenses: dinheiro(linha.expensesCents),
        balance: dinheiro(linha.incomeCents - linha.expensesCents),
        receivable: dinheiro(linha.receivableCents),
        payable: dinheiro(linha.payableCents),
      })),
      totalByProject: {
        income: dinheiro(total.income),
        expenses: dinheiro(total.expenses),
        balance: dinheiro(total.income - total.expenses),
        receivable: dinheiro(total.receivable),
        payable: dinheiro(total.payable),
      },
    }

    return HttpResponse.json(resposta)
  }),
]
