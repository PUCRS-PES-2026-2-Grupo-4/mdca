import { delay, http, HttpResponse } from 'msw'
import type { PaymentResponseDto, TransactionSearchResponseDto } from '../../api/services/financeiro/contrato.ts'
import { mudancasEntre, registrarAuditoria } from '../auditoria.ts'
import { calcularMetricas } from '../calculos/metricas.ts'
import { registrarPagamento } from '../calculos/pagamento.ts'
import { normalizar } from '../calculos/texto.ts'
import { db } from '../db.ts'
import { hoje } from '../relogio.ts'
import type { LinhaTransacao, StatusDeTransacao, TipoDeTransacao } from '../semente.ts'
import { dinheiro, paraTransactionDetail } from '../serializar.ts'
import { EntradaInvalida, motivoObrigatorio, validarTransactionInput } from '../validacao.ts'
import { comFormato, ids, listaDe, ParametroInvalido } from './parametros.ts'
import { erro, rota } from './rota.ts'

const TIPOS: TipoDeTransacao[] = ['entrada', 'saida', 'planejado']
const STATUS: StatusDeTransacao[] = ['pago', 'pendente', 'cancelado']

/** Filtros de `GET /transactions/search` (contrato 1.2); `from`/`to` valem mais que `month`. */
function filtrar(linhas: LinhaTransacao[], parametros: URLSearchParams): LinhaTransacao[] {
  const mes = comFormato(parametros, 'month', /^\d{4}-(0[1-9]|1[0-2])$/, 'yyyy-mm')
  const de = comFormato(parametros, 'from', /^\d{4}-\d{2}-\d{2}$/, 'yyyy-mm-dd')
  const ate = comFormato(parametros, 'to', /^\d{4}-\d{2}-\d{2}$/, 'yyyy-mm-dd')
  const busca = normalizar(parametros.get('search')?.trim() ?? '')
  const tipos = listaDe(parametros, 'type', TIPOS)
  const status = listaDe(parametros, 'status', STATUS)
  const categorias = ids(parametros, 'categoryId')
  const projetos = ids(parametros, 'projectId')
  const contas = ids(parametros, 'accountId')
  const porPeriodo = de !== null || ate !== null

  return linhas.filter(
    (linha) =>
      (porPeriodo
        ? (de === null || linha.date >= de) && (ate === null || linha.date <= ate)
        : mes === null || linha.date.startsWith(mes)) &&
      (!busca || normalizar(linha.description).includes(busca)) &&
      (tipos.length === 0 || tipos.includes(linha.type)) &&
      (status.length === 0 || status.includes(linha.status)) &&
      (categorias.length === 0 || categorias.includes(linha.categoryId)) &&
      (projetos.length === 0 || projetos.includes(linha.projectId)) &&
      (contas.length === 0 || contas.includes(linha.accountId)),
  )
}

const NAO_ENCONTRADO = 'Lançamento não encontrado.'

/** Corpo ou parâmetro recusado pela validação vira a resposta de erro do contrato. */
function recusar(falha: unknown) {
  if (falha instanceof EntradaInvalida) return erro(falha.status, falha.message)
  throw falha
}

/** Mais recente primeiro; na mesma data, o criado por último vem antes. */
function maisRecentePrimeiro(a: LinhaTransacao, b: LinhaTransacao): number {
  return b.date.localeCompare(a.date) || b.id - a.id
}

export const transacoes = [
  // Contrato 1.2: a lista e as métricas dos cards, sempre sobre o mesmo conjunto filtrado.
  http.get(rota('/transactions/search'), async ({ request }) => {
    await delay()

    let encontradas: LinhaTransacao[]
    try {
      encontradas = filtrar(db.transacoes.listar(), new URL(request.url).searchParams)
    } catch (falha) {
      if (falha instanceof ParametroInvalido) return erro(400, falha.message)
      throw falha
    }

    const metricas = calcularMetricas(encontradas)
    const resposta: TransactionSearchResponseDto = {
      transactions: encontradas.sort(maisRecentePrimeiro).map(paraTransactionDetail),
      count: encontradas.length,
      metrics: {
        income: dinheiro(metricas.incomeCents),
        expenses: dinheiro(metricas.expensesCents),
        balance: dinheiro(metricas.balanceCents),
        receivable: dinheiro(metricas.receivableCents),
        payable: dinheiro(metricas.payableCents),
      },
    }

    return HttpResponse.json(resposta)
  }),

  // Depois de `/transactions/search`, para `:id` não casar com "search".
  http.get(rota('/transactions/:id'), async ({ params }) => {
    await delay()

    const transacao = db.transacoes.obter(Number(params.id))
    if (!transacao) return erro(404, NAO_ENCONTRADO)

    return HttpResponse.json(paraTransactionDetail(transacao))
  }),

  // Contrato 2.1: criar. Responde 201 com o TransactionDetail.
  http.post(rota('/transactions'), async ({ request }) => {
    await delay()

    try {
      const dados = validarTransactionInput(await request.json().catch(() => null))
      const criada = db.transacoes.inserir({ ...dados, cancelReason: null })
      registrarAuditoria(request, 'criado', criada, { changes: mudancasEntre(null, criada) })

      return HttpResponse.json(paraTransactionDetail(criada), { status: 201 })
    } catch (falha) {
      return recusar(falha)
    }
  }),

  http.put(rota('/transactions/:id'), async ({ params, request }) => {
    await delay()

    const atual = db.transacoes.obter(Number(params.id))
    if (!atual) return erro(404, NAO_ENCONTRADO)
    if (atual.status === 'cancelado') return erro(409, 'Lançamento cancelado não pode ser editado. Reative antes.')

    try {
      const dados = validarTransactionInput(await request.json().catch(() => null))
      const editada = db.transacoes.atualizar(atual.id, dados)!
      registrarAuditoria(request, 'editado', editada, { changes: mudancasEntre(atual, editada) })

      return HttpResponse.json(paraTransactionDetail(editada))
    } catch (falha) {
      return recusar(falha)
    }
  }),

  // O motivo da exclusão vai na query (`?reason=`): corpo em DELETE nem sempre passa por proxies.
  // A exclusão não apaga: o lançamento sai das leituras e pode ser restaurado pela Auditoria.
  http.delete(rota('/transactions/:id'), async ({ params, request }) => {
    await delay()

    const atual = db.transacoes.obter(Number(params.id))
    if (!atual) return erro(404, NAO_ENCONTRADO)

    let motivo: string
    try {
      motivo = motivoObrigatorio(new URL(request.url).searchParams.get('reason'))
    } catch (falha) {
      return recusar(falha)
    }
    db.transacoes.excluir(atual.id)
    registrarAuditoria(request, 'excluido', atual, { reason: motivo, changes: mudancasEntre(atual, null) })

    return new HttpResponse(null, { status: 204 })
  }),

  http.post(rota('/transactions/:id/cancellation'), async ({ params, request }) => {
    await delay()

    const atual = db.transacoes.obter(Number(params.id))
    if (!atual) return erro(404, NAO_ENCONTRADO)
    if (atual.status === 'cancelado') return erro(409, 'Lançamento já está cancelado.')

    try {
      const corpo = (await request.json().catch(() => null)) as { reason?: unknown } | null
      const motivo = motivoObrigatorio(corpo?.reason)
      const cancelada = db.transacoes.atualizar(atual.id, { status: 'cancelado', cancelReason: motivo })
      registrarAuditoria(request, 'cancelado', cancelada!, { reason: motivo, changes: mudancasEntre(atual, cancelada!) })

      return HttpResponse.json(paraTransactionDetail(cancelada!))
    } catch (falha) {
      return recusar(falha)
    }
  }),

  // Reativar: volta para pendente e limpa o motivo.
  http.delete(rota('/transactions/:id/cancellation'), async ({ params, request }) => {
    await delay()

    const atual = db.transacoes.obter(Number(params.id))
    if (!atual) return erro(404, NAO_ENCONTRADO)
    if (atual.status !== 'cancelado') return erro(409, 'Lançamento não está cancelado.')

    const reativada = db.transacoes.atualizar(atual.id, { status: 'pendente', cancelReason: null })
    registrarAuditoria(request, 'reativado', reativada!, { changes: mudancasEntre(atual, reativada!) })

    return HttpResponse.json(paraTransactionDetail(reativada!))
  }),
  // Contrato 2.1: restaurar um lançamento excluído. Volta como estava antes da exclusão.
  http.post(rota('/transactions/:id/restoration'), async ({ params, request }) => {
    await delay()

    const restaurada = db.transacoes.restaurar(Number(params.id))
    if (!restaurada) return erro(404, 'Lançamento excluído não encontrado.')
    registrarAuditoria(request, 'restaurado', restaurada, { changes: mudancasEntre(null, restaurada) })

    return HttpResponse.json(paraTransactionDetail(restaurada))
  }),

  // Contrato 2.1: registrar como pago. Cria a transação efetiva e consome (ou avança) a pendência.
  http.post(rota('/transactions/:id/payment'), async ({ params, request }) => {
    await delay()

    const pendente = db.transacoes.obter(Number(params.id))
    if (!pendente) return erro(404, NAO_ENCONTRADO)
    if (pendente.status !== 'pendente') return erro(409, 'Só é possível registrar o pagamento de um lançamento pendente.')

    // O corpo é opcional: sem `date`, o pagamento é de hoje.
    const corpo = (await request.json().catch(() => null)) as { date?: unknown } | null
    const data = corpo?.date ?? hoje()
    if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(data))) {
      return erro(400, 'date inválida. Use yyyy-mm-dd.')
    }

    registrarAuditoria(request, 'pago', pendente, {
      changes: mudancasEntre(pendente, { ...pendente, status: 'pago' }),
    })
    const pagamento = registrarPagamento(pendente, data)
    const paga = db.transacoes.inserir(pagamento.paga)
    let restante: LinhaTransacao | undefined
    if (pagamento.pendente) {
      restante = db.transacoes.atualizar(pendente.id, pagamento.pendente)
    } else {
      // Os comprovantes da pendência passam a ser do lançamento que a substitui.
      for (const anexo of db.anexos.daTransacao(pendente.id)) db.anexos.atualizar(anexo.id, { transactionId: paga.id })
      db.transacoes.remover(pendente.id)
    }

    const resposta: PaymentResponseDto = {
      transaction: paraTransactionDetail(paga),
      pending: restante ? paraTransactionDetail(restante) : null,
    }

    return HttpResponse.json(resposta)
  }),
]
