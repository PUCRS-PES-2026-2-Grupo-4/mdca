import { delay, http, HttpResponse } from 'msw'
import type {
  ReportColumnDto,
  ReportExportInputDto,
  TransactionStatusDto,
  TransactionTypeDto,
} from '../../api/services/financeiro/contrato.ts'
import { db } from '../db.ts'
import { hoje } from '../relogio.ts'
import type { LinhaTransacao } from '../semente.ts'
import { dinheiro } from '../serializar.ts'
import { erro, rota } from './rota.ts'

// Contrato 2.5 (docs/api/financeiro-rotas.md): mesmas regras do financial-service,
// mas o mock só gera CSV. O XLSX fica com o serviço de verdade.

const TIPOS: Record<TransactionTypeDto, string> = { entrada: 'Entrada', saida: 'Saída', planejado: 'Planejado' }
const STATUS: Record<TransactionStatusDto, string> = { pago: 'Pago', pendente: 'Pendente', cancelado: 'Cancelado' }
const FREQUENCIAS = { mensal: 'Mensal', quinzenal: 'Quinzenal', semanal: 'Semanal' } as const

const CABECALHOS: Record<ReportColumnDto, string> = {
  date: 'Data',
  description: 'Descrição',
  type: 'Tipo',
  amount: 'Valor',
  category: 'Categoria',
  project: 'Projeto',
  account: 'Conta',
  partner: 'Parceiro',
  status: 'Status',
  attachments: 'Anexos',
  recurrence: 'Recorrência',
}
const COLUNAS = Object.keys(CABECALHOS) as ReportColumnDto[]
const COLUNAS_PADRAO: ReportColumnDto[] = ['date', 'description', 'type', 'amount', 'category', 'project', 'status']
const DATA = /^\d{4}-\d{2}-\d{2}$/

class CorpoInvalido extends Error {}

function lerCorpo(corpo: unknown): Required<Omit<ReportExportInputDto, 'from' | 'to'>> & { from?: string; to?: string } {
  if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) {
    throw new CorpoInvalido('Corpo da requisição inválido.')
  }
  const entrada = corpo as ReportExportInputDto
  if (entrada.format !== 'csv' && entrada.format !== 'xlsx') {
    throw new CorpoInvalido(`format inválido: "${entrada.format ?? ''}". Use csv, xlsx.`)
  }
  for (const nome of ['from', 'to'] as const) {
    const valor = entrada[nome]
    if (valor && (!DATA.test(valor) || Number.isNaN(Date.parse(valor)))) {
      throw new CorpoInvalido(`${nome} inválido: "${valor}". Use yyyy-mm-dd.`)
    }
  }
  if (entrada.from && entrada.to && entrada.from > entrada.to) {
    throw new CorpoInvalido('from não pode ser posterior a to.')
  }
  const tipoInvalido = entrada.types?.find((tipo) => !(tipo in TIPOS))
  if (tipoInvalido) throw new CorpoInvalido(`types inválido: "${tipoInvalido}". Use entrada, saida, planejado.`)
  const statusInvalido = entrada.statuses?.find((status) => !(status in STATUS))
  if (statusInvalido) throw new CorpoInvalido(`statuses inválido: "${statusInvalido}". Use pago, pendente, cancelado.`)
  for (const nome of ['projectIds', 'categoryIds'] as const) {
    const invalido = entrada[nome]?.find((id) => !Number.isInteger(id) || id <= 0)
    if (invalido !== undefined) throw new CorpoInvalido(`${nome} inválido: ${invalido}.`)
  }

  const colunas = entrada.columns ?? COLUNAS_PADRAO
  if (colunas.length === 0) throw new CorpoInvalido('columns: selecione pelo menos uma coluna.')
  const desconhecida = colunas.find((coluna) => !COLUNAS.includes(coluna))
  if (desconhecida) throw new CorpoInvalido(`columns inválido: "${desconhecida}". Use ${COLUNAS.join(', ')}.`)
  const repetida = colunas.find((coluna, i) => colunas.indexOf(coluna) !== i)
  if (repetida) throw new CorpoInvalido(`columns: "${repetida}" repetida.`)

  return {
    format: entrada.format,
    from: entrada.from || undefined,
    to: entrada.to || undefined,
    projectIds: entrada.projectIds ?? [],
    categoryIds: entrada.categoryIds ?? [],
    types: entrada.types ?? [],
    statuses: entrada.statuses ?? [],
    columns: colunas,
    includeTotals: entrada.includeTotals ?? true,
  }
}

// Planilhas em pt-BR leem "," como decimal, por isso o CSV separa campos com ";".
const decimal = (centavos: number) => dinheiro(centavos).replace('.', ',')
const nomeDe = (linhas: { id: number; name: string }[], id: number) => linhas.find((l) => l.id === id)?.name ?? ''
const nomeDoProjeto = (id: number) => nomeDe(db.projetos.listar(), id) || `Projeto ${id}`

function celula(linha: LinhaTransacao, coluna: ReportColumnDto): string {
  switch (coluna) {
    case 'date':
      return linha.date.split('-').reverse().join('/')
    case 'description':
      return linha.description
    case 'type':
      return TIPOS[linha.type]
    case 'amount':
      // O sinal fica no valor: a coluna Tipo pode não ser exportada.
      return decimal(linha.type === 'entrada' ? linha.amountCents : -linha.amountCents)
    case 'category':
      return nomeDe(db.categorias.listar(), linha.categoryId)
    case 'project':
      return nomeDoProjeto(linha.projectId)
    case 'account':
      return nomeDe(db.contas.listar(), linha.accountId)
    case 'partner':
      return linha.partnerId === null ? '' : nomeDe(db.parceiros.listar(), linha.partnerId)
    case 'status':
      return STATUS[linha.status]
    case 'attachments':
      return String(db.anexos.daTransacao(linha.id).length)
    case 'recurrence':
      return linha.recurrence ? FREQUENCIAS[linha.recurrence.frequency] : 'Não'
  }
}

/**
 * Totais por grupo: Entradas e Saídas só com pagos, A receber e A pagar só com pendentes
 * (planejado é sempre a pagar); cancelados não contam e Saldo = Entradas − Saídas.
 */
function totais(cabecalho: string, linhas: LinhaTransacao[], grupo: (linha: LinhaTransacao) => [number, string]) {
  type Somas = { nome: string; entrada: number; saida: number; aReceber: number; aPagar: number }
  const zeros = { entrada: 0, saida: 0, aReceber: 0, aPagar: 0 }
  const porId = new Map<number, Somas>()
  const geral: Somas = { nome: 'Total geral', ...zeros }
  for (const linha of linhas) {
    if (linha.status === 'cancelado') continue
    const [id, nome] = grupo(linha)
    const somas = porId.get(id) ?? { nome, ...zeros }
    porId.set(id, somas)
    const entra = linha.type === 'entrada'
    const coluna = linha.status === 'pago' ? (entra ? 'entrada' : 'saida') : entra ? 'aReceber' : 'aPagar'
    somas[coluna] += linha.amountCents
    geral[coluna] += linha.amountCents
  }
  const ordenadas = [...porId.entries()]
    .sort(([idA, a], [idB, b]) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }) || idA - idB)
    .map(([, somas]) => somas)
  const linhaDe = (s: Somas) => [
    s.nome,
    decimal(s.entrada),
    decimal(s.saida),
    decimal(s.aReceber),
    decimal(s.aPagar),
    decimal(s.entrada - s.saida),
  ]

  return [[cabecalho, 'Entradas', 'Saídas', 'A receber', 'A pagar', 'Saldo'], ...ordenadas.map(linhaDe), linhaDe(geral)]
}

/** Campo CSV: aspas quando preciso e apóstrofo antes de algo que o Excel leria como fórmula. */
function campo(valor: string): string {
  const seguro = /^[=+\-@\t\r]/.test(valor) && !/^-?\d+,\d{2}$/.test(valor) ? `'${valor}` : valor

  return /[";\n\r]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro
}

function paraCsv(tabelas: string[][][]): string {
  const linhas = tabelas.map((tabela) =>
    tabela.map((linha) => (linha.length === 1 && linha[0] === '' ? '""' : linha.map(campo).join(';'))).join('\n'),
  )

  return `\uFEFF${linhas.join('\n\n')}\n`
}

function nomeDoArquivo(): string {
  const agora = new Date()
  const hora = [agora.getHours(), agora.getMinutes(), agora.getSeconds()].map((n) => String(n).padStart(2, '0'))

  return `relatorio-${hoje()}-${hora.join('-')}.csv`
}

export const relatorios = [
  http.post(rota('/transactions/export'), async ({ request }) => {
    await delay()

    let filtros: ReturnType<typeof lerCorpo>
    try {
      filtros = lerCorpo(await request.json().catch(() => null))
    } catch (falha) {
      if (falha instanceof CorpoInvalido) return erro(400, falha.message)
      throw falha
    }
    if (filtros.format === 'xlsx') {
      return erro(501, 'O mock server só gera CSV. Para .xlsx, use o financial-service.')
    }

    const linhas = db.transacoes
      .listar()
      .filter(
        (l) =>
          (!filtros.from || l.date >= filtros.from) &&
          (!filtros.to || l.date <= filtros.to) &&
          (filtros.projectIds.length === 0 || filtros.projectIds.includes(l.projectId)) &&
          (filtros.categoryIds.length === 0 || filtros.categoryIds.includes(l.categoryId)) &&
          (filtros.types.length === 0 || filtros.types.includes(l.type)) &&
          (filtros.statuses.length === 0 || filtros.statuses.includes(l.status)),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)

    const tabelas = [
      [filtros.columns.map((coluna) => CABECALHOS[coluna]), ...linhas.map((l) => filtros.columns.map((c) => celula(l, c)))],
    ]
    if (filtros.includeTotals) {
      tabelas.push(
        totais('Categoria', linhas, (l) => [l.categoryId, nomeDe(db.categorias.listar(), l.categoryId)]),
        totais('Projeto', linhas, (l) => [l.projectId, nomeDoProjeto(l.projectId)]),
      )
    }

    return new HttpResponse(paraCsv(tabelas), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${nomeDoArquivo()}"`,
      },
    })
  }),
]
