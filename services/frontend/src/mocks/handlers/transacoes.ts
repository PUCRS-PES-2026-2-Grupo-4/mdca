import { delay, http, HttpResponse } from 'msw'
import type { TransactionSearchResponseDto } from '../../api/services/financeiro/contrato.ts'
import { calcularMetricas } from '../calculos/metricas.ts'
import { normalizar } from '../calculos/texto.ts'
import { db } from '../db.ts'
import type { LinhaTransacao, StatusDeTransacao, TipoDeTransacao } from '../semente.ts'
import { dinheiro, paraTransactionDetail } from '../serializar.ts'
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
]
