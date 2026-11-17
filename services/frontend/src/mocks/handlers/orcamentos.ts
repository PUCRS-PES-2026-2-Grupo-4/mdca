import { delay, http, HttpResponse } from 'msw'
import type { BudgetDto, BudgetSearchResponseDto } from '../../api/services/financeiro/contrato.ts'
import { calcularUsoDoOrcamento } from '../calculos/orcamentos.ts'
import { db } from '../db.ts'
import { hoje } from '../relogio.ts'
import type { LinhaOrcamento, PeriodoDeOrcamento } from '../semente.ts'
import { dinheiro } from '../serializar.ts'
import { EntradaInvalida, validarBudgetInput } from '../validacao.ts'
import { comFormato, ids, listaDe, ParametroInvalido } from './parametros.ts'
import { erro, rota } from './rota.ts'

const PERIODOS: PeriodoDeOrcamento[] = ['Mensal', 'Semestral', 'Anual']
const NAO_ENCONTRADO = 'Orçamento não encontrado.'

const mesCorrente = () => hoje().slice(0, 7)

/** Linha do banco para o card do contrato (1.4), com o uso calculado para o mês `mes`. */
function paraBudget(orcamento: LinhaOrcamento, mes: string): BudgetDto {
  const uso = calcularUsoDoOrcamento(orcamento, db.transacoes.listar(), mes)

  return {
    id: orcamento.id,
    projectId: orcamento.projectId,
    projectName: db.projetos.obter(orcamento.projectId)?.name ?? '',
    period: orcamento.period,
    amount: dinheiro(orcamento.amountCents),
    realized: dinheiro(uso.realizedCents),
    planned: dinheiro(uso.plannedCents),
    available: dinheiro(orcamento.amountCents - uso.realizedCents),
    income: dinheiro(uso.incomeCents),
    expenses: dinheiro(uso.realizedCents),
    balance: dinheiro(uso.incomeCents - uso.realizedCents),
    overLimit: uso.realizedCents > orcamento.amountCents,
  }
}

/** Um projeto tem no máximo um orçamento por período. */
function jaExiste(dados: Omit<LinhaOrcamento, 'id'>, ignorarId?: number): boolean {
  return db.orcamentos
    .listar()
    .some((outro) => outro.id !== ignorarId && outro.projectId === dados.projectId && outro.period === dados.period)
}

function conflito(dados: Omit<LinhaOrcamento, 'id'>) {
  const projeto = db.projetos.obter(dados.projectId)?.name ?? `Projeto ${dados.projectId}`

  return erro(409, `${projeto} já tem um orçamento ${dados.period.toLowerCase()}.`)
}

function recusar(falha: unknown) {
  if (falha instanceof EntradaInvalida) return erro(falha.status, falha.message)
  throw falha
}

export const orcamentos = [
  // Contrato 1.4: os cards, com realizado, planejado e disponível derivados das transações.
  http.get(rota('/budgets/search'), async ({ request }) => {
    await delay()

    const parametros = new URL(request.url).searchParams
    try {
      const mes = comFormato(parametros, 'month', /^\d{4}-(0[1-9]|1[0-2])$/, 'yyyy-mm') ?? mesCorrente()
      const projetos = ids(parametros, 'projectId')
      const periodos = listaDe(parametros, 'period', PERIODOS)
      const [acimaDoLimite] = listaDe(parametros, 'overLimit', ['true', 'false'])

      const budgets = db.orcamentos
        .listar()
        .filter(
          (orcamento) =>
            (projetos.length === 0 || projetos.includes(orcamento.projectId)) &&
            (periodos.length === 0 || periodos.includes(orcamento.period)),
        )
        .map((orcamento) => paraBudget(orcamento, mes))
        .filter((budget) => acimaDoLimite !== 'true' || budget.overLimit)
      const resposta: BudgetSearchResponseDto = { month: mes, budgets }

      return HttpResponse.json(resposta)
    } catch (falha) {
      if (falha instanceof ParametroInvalido) return erro(400, falha.message)
      throw falha
    }
  }),

  // Contrato 2.2: criar. Responde 201 com o card.
  http.post(rota('/budgets'), async ({ request }) => {
    await delay()

    try {
      const dados = validarBudgetInput(await request.json().catch(() => null))
      if (jaExiste(dados)) return conflito(dados)

      return HttpResponse.json(paraBudget(db.orcamentos.inserir(dados), mesCorrente()), { status: 201 })
    } catch (falha) {
      return recusar(falha)
    }
  }),

  http.put(rota('/budgets/:id'), async ({ params, request }) => {
    await delay()

    const id = Number(params.id)
    if (!db.orcamentos.obter(id)) return erro(404, NAO_ENCONTRADO)

    try {
      const dados = validarBudgetInput(await request.json().catch(() => null))
      if (jaExiste(dados, id)) return conflito(dados)

      return HttpResponse.json(paraBudget(db.orcamentos.atualizar(id, dados)!, mesCorrente()))
    } catch (falha) {
      return recusar(falha)
    }
  }),

  // As transações não guardam o orçamento no mock: excluir não mexe nelas.
  http.delete(rota('/budgets/:id'), async ({ params }) => {
    await delay()

    if (!db.orcamentos.remover(Number(params.id))) return erro(404, NAO_ENCONTRADO)

    return new HttpResponse(null, { status: 204 })
  }),
]
