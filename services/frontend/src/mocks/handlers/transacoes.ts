import { delay, http, HttpResponse } from 'msw'
import type { TransactionSearchResponseDto } from '../../api/services/financeiro/contrato.ts'
import { calcularMetricas } from '../calculos/metricas.ts'
import { normalizar } from '../calculos/texto.ts'
import { db } from '../db.ts'
import type { LinhaTransacao, StatusDeTransacao, TipoDeTransacao } from '../semente.ts'
import { dinheiro, paraTransactionDetail } from '../serializar.ts'
import { EntradaInvalida, motivoObrigatorio, validarTransactionInput } from '../validacao.ts'
import { erro, rota } from './rota.ts'

const TIPOS: TipoDeTransacao[] = ['entrada', 'saida', 'planejado']
const STATUS: StatusDeTransacao[] = ['pago', 'pendente', 'cancelado']

/** Parâmetro inválido da query: vira `400` com a mensagem. */
class ParametroInvalido extends Error {}

/** Lista separada por vírgula (`type=entrada,saida`); sem o parâmetro, lista vazia. */
function lista(parametros: URLSearchParams, nome: string): string[] {
  return (parametros.get(nome) ?? '')
    .split(',')
    .map((valor) => valor.trim())
    .filter(Boolean)
}

function listaDe<T extends string>(parametros: URLSearchParams, nome: string, validos: T[]): T[] {
  const valores = lista(parametros, nome)
  const invalido = valores.find((valor) => !validos.includes(valor as T))
  if (invalido) throw new ParametroInvalido(`${nome} inválido: "${invalido}". Use ${validos.join(', ')}.`)

  return valores as T[]
}

function ids(parametros: URLSearchParams, nome: string): number[] {
  return lista(parametros, nome).map((valor) => {
    const id = Number(valor)
    if (!Number.isInteger(id) || id <= 0) throw new ParametroInvalido(`${nome} inválido: "${valor}".`)

    return id
  })
}

function comFormato(parametros: URLSearchParams, nome: string, formato: RegExp, exemplo: string): string | null {
  const valor = parametros.get(nome)
  if (valor !== null && !formato.test(valor)) {
    throw new ParametroInvalido(`${nome} inválido: "${valor}". Use ${exemplo}.`)
  }

  return valor
}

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
        pending: dinheiro(metricas.pendingCents),
      },
    }

    return HttpResponse.json(resposta)
  }),

  // Contrato 2.1: criar. Responde 201 com o TransactionDetail.
  http.post(rota('/transactions'), async ({ request }) => {
    await delay()

    try {
      const dados = validarTransactionInput(await request.json().catch(() => null))
      const criada = db.transacoes.inserir({ ...dados, cancelReason: null })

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

      return HttpResponse.json(paraTransactionDetail(db.transacoes.atualizar(atual.id, dados)!))
    } catch (falha) {
      return recusar(falha)
    }
  }),

  // O motivo da exclusão vai na query (`?reason=`): corpo em DELETE nem sempre passa por proxies.
  http.delete(rota('/transactions/:id'), async ({ params, request }) => {
    await delay()

    const atual = db.transacoes.obter(Number(params.id))
    if (!atual) return erro(404, NAO_ENCONTRADO)

    try {
      motivoObrigatorio(new URL(request.url).searchParams.get('reason'))
    } catch (falha) {
      return recusar(falha)
    }
    db.transacoes.remover(atual.id)

    return new HttpResponse(null, { status: 204 })
  }),

  http.post(rota('/transactions/:id/cancellation'), async ({ params, request }) => {
    await delay()

    const atual = db.transacoes.obter(Number(params.id))
    if (!atual) return erro(404, NAO_ENCONTRADO)
    if (atual.status === 'cancelado') return erro(409, 'Lançamento já está cancelado.')

    try {
      const corpo = (await request.json().catch(() => null)) as { reason?: unknown } | null
      const cancelada = db.transacoes.atualizar(atual.id, {
        status: 'cancelado',
        cancelReason: motivoObrigatorio(corpo?.reason),
      })

      return HttpResponse.json(paraTransactionDetail(cancelada!))
    } catch (falha) {
      return recusar(falha)
    }
  }),

  // Reativar: volta para pendente e limpa o motivo.
  http.delete(rota('/transactions/:id/cancellation'), async ({ params }) => {
    await delay()

    const atual = db.transacoes.obter(Number(params.id))
    if (!atual) return erro(404, NAO_ENCONTRADO)
    if (atual.status !== 'cancelado') return erro(409, 'Lançamento não está cancelado.')

    const reativada = db.transacoes.atualizar(atual.id, { status: 'pendente', cancelReason: null })

    return HttpResponse.json(paraTransactionDetail(reativada!))
  }),
]
