import type { BudgetInputDto, CategoryInputDto, PartnerInputDto, TransactionInputDto } from '../api/services/financeiro/contrato.ts'
import { db } from './db.ts'
import type {
  LinhaCategoria,
  LinhaOrcamento,
  LinhaRecorrencia,
  LinhaTransacao,
  PeriodoDeOrcamento,
} from './semente.ts'

/** Corpo recusado: `400` para formato inválido, `422` para referência que não existe. */
export class EntradaInvalida extends Error {
  readonly status: 400 | 422

  constructor(status: 400 | 422, mensagem: string) {
    super(mensagem)
    this.status = status
  }
}

const TIPOS = ['entrada', 'saida', 'planejado']
const FREQUENCIAS = ['mensal', 'quinzenal', 'semanal']
const VALOR = /^\d{1,12}(\.\d{1,2})?$/
const DATA = /^\d{4}-\d{2}-\d{2}$/
/** Tamanhos das colunas `VARCHAR(n)` do financial-service (`description`, `partners.name`). */
const MAXIMO_DESCRICAO = 200
const MAXIMO_NOME_DE_PARCEIRO = 120

/**
 * Conta caracteres como o Postgres conta num `VARCHAR(n)`: por code point. `.length` conta
 * unidades UTF-16, e um emoji fora do BMP valeria 2.
 */
function caracteres(texto: string): number {
  return [...texto].length
}

function dataValida(valor: unknown): valor is string {
  return typeof valor === 'string' && DATA.test(valor) && !Number.isNaN(new Date(`${valor}T00:00:00Z`).getTime())
}

function referencia(
  corpo: Record<string, unknown>,
  campo: string,
  linhas: { id: number }[],
  nome: string,
): number {
  const id = corpo[campo]
  if (typeof id !== 'number' || !Number.isInteger(id)) throw new EntradaInvalida(400, `${campo} é obrigatório.`)
  if (!linhas.some((linha) => linha.id === id)) throw new EntradaInvalida(422, `${nome} ${id} não existe.`)

  return id
}

function recorrencia(valor: unknown): LinhaRecorrencia | null {
  if (valor === undefined || valor === null) return null

  const { frequency, end } = valor as Partial<LinhaRecorrencia>
  if (!frequency || !FREQUENCIAS.includes(frequency)) {
    throw new EntradaInvalida(400, `recurrence.frequency inválida. Use ${FREQUENCIAS.join(', ')}.`)
  }
  if (!end || end.mode === 'nunca') return { frequency, end: { mode: 'nunca' } }
  if (end.mode === 'ocorrencias') {
    if (!/^[1-9]\d*$/.test(end.value ?? '')) {
      throw new EntradaInvalida(400, 'recurrence.end.value deve ser o número de ocorrências.')
    }

    return { frequency, end: { mode: 'ocorrencias', value: end.value } }
  }
  if (end.mode === 'data') {
    if (!dataValida(end.value)) throw new EntradaInvalida(400, 'recurrence.end.value deve ser uma data yyyy-mm-dd.')

    return { frequency, end: { mode: 'data', value: end.value } }
  }

  throw new EntradaInvalida(400, 'recurrence.end.mode inválido. Use nunca, ocorrencias, data.')
}

/**
 * Confere o `TransactionInput` do contrato (2.1) e devolve os campos prontos para o
 * banco. São as regras que hoje só o formulário conhece e que o backend precisa garantir.
 */
export function validarTransactionInput(entrada: unknown): Omit<LinhaTransacao, 'id' | 'cancelReason'> {
  if (typeof entrada !== 'object' || entrada === null) throw new EntradaInvalida(400, 'Corpo da requisição inválido.')
  const corpo = entrada as Record<string, unknown> & Partial<TransactionInputDto>

  if (typeof corpo.description !== 'string' || !corpo.description.trim()) {
    throw new EntradaInvalida(400, 'description é obrigatória.')
  }
  if (caracteres(corpo.description.trim()) > MAXIMO_DESCRICAO) {
    throw new EntradaInvalida(400, `description muito longa: máximo ${MAXIMO_DESCRICAO} caracteres.`)
  }
  if (typeof corpo.type !== 'string' || !TIPOS.includes(corpo.type)) {
    throw new EntradaInvalida(400, `type inválido. Use ${TIPOS.join(', ')}.`)
  }
  if (corpo.status === 'cancelado') {
    throw new EntradaInvalida(400, 'Para cancelar, use POST /transactions/{id}/cancellation com o motivo.')
  }
  if (corpo.status !== 'pago' && corpo.status !== 'pendente') {
    throw new EntradaInvalida(400, 'status inválido. Use pago, pendente.')
  }
  if (typeof corpo.amount !== 'string' || !VALOR.test(corpo.amount) || Number(corpo.amount) <= 0) {
    throw new EntradaInvalida(400, 'amount inválido. Use um decimal maior que zero, como "1500.50".')
  }
  if (!dataValida(corpo.date)) throw new EntradaInvalida(400, 'date inválida. Use yyyy-mm-dd.')

  const partnerId =
    corpo.partnerId === undefined || corpo.partnerId === null
      ? null
      : referencia(corpo, 'partnerId', db.parceiros.listar(), 'Parceiro')

  const categoryId = referencia(corpo, 'categoryId', db.categorias.listar(), 'Categoria')
  const projectId = referencia(corpo, 'projectId', db.projetos.listar(), 'Projeto')
  const accountId = referencia(corpo, 'accountId', db.contas.listar(), 'Conta')
  // A conta tem que ser do projeto do lançamento, como no backend (`writeAccountOutsideProject`).
  if (db.contas.obter(accountId)?.projectId !== projectId) {
    throw new EntradaInvalida(422, `Conta ${accountId} não pertence ao projeto ${projectId}.`)
  }

  return {
    description: corpo.description.trim(),
    type: corpo.type as LinhaTransacao['type'],
    status: corpo.status,
    amountCents: Math.round(Number(corpo.amount) * 100),
    date: corpo.date,
    categoryId,
    projectId,
    accountId,
    partnerId,
    notes: typeof corpo.notes === 'string' ? corpo.notes : '',
    recurrence: recorrencia(corpo.recurrence),
  }
}

/** Motivo obrigatório de cancelar e de excluir: vai para a auditoria. */
export function motivoObrigatorio(valor: unknown): string {
  if (typeof valor !== 'string' || !valor.trim()) throw new EntradaInvalida(400, 'Informe o motivo (reason).')

  return valor.trim()
}

const PERIODOS_DE_ORCAMENTO: PeriodoDeOrcamento[] = ['Mensal', 'Semestral', 'Anual']

/** Confere o `BudgetInput` do contrato (2.2) e devolve os campos prontos para o banco. */
export function validarBudgetInput(entrada: unknown): Omit<LinhaOrcamento, 'id'> {
  if (typeof entrada !== 'object' || entrada === null) throw new EntradaInvalida(400, 'Corpo inválido.')
  const corpo = entrada as Record<string, unknown> & Partial<BudgetInputDto>

  const projectId = referencia(corpo, 'projectId', db.projetos.listar(), 'Projeto')
  if (typeof corpo.amount !== 'string' || !VALOR.test(corpo.amount) || Number(corpo.amount) <= 0) {
    throw new EntradaInvalida(400, 'amount inválido. Use um valor maior que zero, como "1500.50".')
  }
  if (!PERIODOS_DE_ORCAMENTO.includes(corpo.period as PeriodoDeOrcamento)) {
    throw new EntradaInvalida(400, `period inválido. Use ${PERIODOS_DE_ORCAMENTO.join(', ')}.`)
  }

  return {
    projectId,
    amountCents: Math.round(Number(corpo.amount) * 100),
    period: corpo.period as PeriodoDeOrcamento,
  }
}

const TIPOS_DE_CATEGORIA: LinhaCategoria['kind'][] = ['receita', 'despesa']

/** Confere o corpo de `POST /categories`. Sem `kind`, vale despesa, como no financial-service. */
export function validarCategoryInput(entrada: unknown): Omit<LinhaCategoria, 'id'> {
  if (typeof entrada !== 'object' || entrada === null) throw new EntradaInvalida(400, 'Corpo inválido.')
  const corpo = entrada as Record<string, unknown> & Partial<CategoryInputDto>

  const name = typeof corpo.name === 'string' ? corpo.name.trim() : ''
  if (!name) throw new EntradaInvalida(400, 'o nome da categoria é obrigatório')
  if (corpo.kind !== undefined && !TIPOS_DE_CATEGORIA.includes(corpo.kind)) {
    throw new EntradaInvalida(400, `kind inválido. Use ${TIPOS_DE_CATEGORIA.join(', ')}.`)
  }

  return { name, kind: corpo.kind ?? 'despesa' }
}

/** Confere o corpo de `POST /partners` (2.3): por enquanto só o nome. */
export function validarPartnerInput(entrada: unknown): { name: string } {
  if (typeof entrada !== 'object' || entrada === null) throw new EntradaInvalida(400, 'Corpo inválido.')
  const corpo = entrada as Record<string, unknown> & Partial<PartnerInputDto>

  const name = typeof corpo.name === 'string' ? corpo.name.trim() : ''
  if (!name) throw new EntradaInvalida(400, 'o nome do parceiro é obrigatório')
  if (caracteres(name) > MAXIMO_NOME_DE_PARCEIRO) {
    throw new EntradaInvalida(400, `name muito longo: máximo ${MAXIMO_NOME_DE_PARCEIRO} caracteres.`)
  }

  return { name }
}
