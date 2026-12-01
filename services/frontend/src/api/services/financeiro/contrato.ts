/**
 * Formatos que trafegam na API do financeiro, exatamente como em
 * `docs/api/financeiro-rotas.md`: nomes em inglês, dinheiro como string decimal
 * (`"1500.50"`) e ids numéricos.
 *
 * Só os services e os `adaptar-*.ts` usam estes tipos. As páginas trabalham com os
 * tipos de domínio (`lancamentos/types.ts`, …), já com número e nomes em português.
 */
export type TransactionTypeDto = 'entrada' | 'saida' | 'planejado'
export type TransactionStatusDto = 'pago' | 'pendente' | 'cancelado'

export type RecurrenceDto = {
  frequency: 'mensal' | 'quinzenal' | 'semanal'
  end: { mode: 'nunca' | 'ocorrencias' | 'data'; value?: string }
}

export type AttachmentDto = { id: number; name: string; url: string }

export type TransactionSummaryDto = {
  id: number
  description: string
  type: TransactionTypeDto
  status: TransactionStatusDto
  amount: string
  date: string
  categoryId: number
  categoryName: string
  projectId: number
  projectName: string
  accountId: number
  accountName: string
  recurring: boolean
  cancelReason: string | null
}

export type TransactionDetailDto = TransactionSummaryDto & {
  partnerId: number | null
  partnerName: string | null
  notes: string
  attachments: AttachmentDto[]
  recurrence: RecurrenceDto | null
}

/** Categoria das rotas de referência; `kind` diz se ela serve para receita ou despesa. */
export type CategoryDto = { id: number; name: string; kind: 'receita' | 'despesa' }

/** Corpo de `POST /categories`. Sem `kind`, o backend cria como despesa. */
export type CategoryInputDto = { name: string; kind?: CategoryDto['kind'] }

/** Item das demais rotas de referência (parceiros, projetos). */
export type LookupDto = { id: number; name: string }

/** Item de `GET /accounts`: a conta e o projeto dela, para o formulário só oferecer as do projeto. */
export type AccountLookupDto = LookupDto & { projectId: number }

/** Conta (ou caixa) de um projeto, como `/projects/{projectId}/accounts` devolve (2.3). */
export type AccountDto = {
  id: number
  projectId: number
  name: string
  bank: string
  agency: string
  number: string
}

/** Corpo de `POST`/`PATCH /projects/{projectId}/accounts[/{id}]`: os quatro campos são obrigatórios no `POST`. */
export type AccountInputDto = Pick<AccountDto, 'name' | 'bank' | 'agency' | 'number'>

/** Corpo de `POST /partners` (2.3): por enquanto o parceiro é cadastrado só pelo nome. */
export type PartnerInputDto = { name: string }

/** Contribuição de um parceiro na tela de Parceiros. */
export type PartnerContributionDto = {
  id: number
  description: string
  /** Valor absoluto em decimal, como no resto do contrato. */
  amount: string
  /** ISO aaaa-mm-dd. */
  date: string
}

/** Parceiro com os totais e o histórico que a tela de Parceiros mostra. */
export type PartnerPageItemDto = LookupDto & {
  type: string
  email: string
  phone: string
  recurring: boolean
  /** Soma das entradas pagas ligadas ao parceiro. */
  total: string
  contributions: number
  /** Data ISO da contribuição paga mais recente; `null` quando ainda não houve. */
  lastContribution: string | null
  projects: string[]
  /** Últimos seis meses, do mais antigo para o mais novo. */
  contributionsByMonth: { month: string; amount: string }[]
  /** Mais recente primeiro. */
  history: PartnerContributionDto[]
}

/** Resposta de `GET /pages/parceiros`: a lista com os totais já calculados. */
export type PartnerPageResponseDto = { partners: PartnerPageItemDto[] }

/** Resposta de `GET /transactions/search`: os itens e as métricas calculadas sobre eles. */
export type TransactionSearchResponseDto = {
  transactions: TransactionDetailDto[]
  count: number
  metrics: {
    income: string
    expenses: string
    balance: string
    /** Entradas pendentes. */
    receivable: string
    /** Saídas e planejados pendentes. */
    payable: string
  }
}

/** Corpo de `POST /transactions` e `PUT /transactions/{id}`. Anexos vão por rota própria. */
export type TransactionInputDto = {
  type: TransactionTypeDto
  description: string
  amount: string
  date: string
  categoryId: number
  projectId: number
  accountId: number
  /** Na prática só `pago` e `pendente`: cancelar tem rota própria, que exige o motivo. */
  status: TransactionStatusDto
  partnerId?: number | null
  notes?: string
  recurrence?: RecurrenceDto | null
}

/** Linha de resultado por projeto da Visão geral; o total usa os mesmos campos, sem o projeto. */
export type ProjectResultDto = {
  projectId: number
  projectName: string
  income: string
  expenses: string
  balance: string
  receivable: string
  payable: string
}

/** Resposta de `GET /pages/visao-geral`: tudo o que a tela mostra, numa chamada. */
export type VisaoGeralResponseDto = {
  month: string
  result: {
    income: string
    expenses: string
    balance: string
    /** Entradas pendentes do mês. */
    receivable: string
    /** Saídas e planejados pendentes do mês. */
    payable: string
    projectedBalance30d: string
  }
  latestTransactions: TransactionSummaryDto[]
  activeRecurringCount: number
  upcomingDue: TransactionSummaryDto[]
  budgetUsage: { projectId: number; projectName: string; total: string; spent: string; pct: number }[]
  expensesByCategory: { categoryId: number; categoryName: string; amount: string; pct: number }[]
  incomeByCategory: { categoryId: number; categoryName: string; amount: string; pct: number }[]
  byProject: ProjectResultDto[]
  totalByProject: Omit<ProjectResultDto, 'projectId' | 'projectName'>
}

export type PendingPeriodDto = 'atrasadas' | 'hoje' | '7d' | '30d' | 'todas'

/** Resposta de `GET /transactions/pending/search`: a lista agrupada, os cards e o gráfico. */
export type PendingSearchResponseDto = {
  today: string
  total: number
  /** Agrupadas pelo vencimento; a chave é a data ou `atrasadas`, que vem primeiro. */
  groups: { key: string; items: TransactionSummaryDto[] }[]
  metrics: {
    currentBalance: string
    receivable: string
    payable: string
    projectedBalance30d: string
  }
  projection: { milestone: string; balance: string }[]
}

/**
 * Resposta de `POST /transactions/{id}/payment`: o lançamento pago que foi criado e como
 * ficou a pendência (`null` se foi consumida; a recorrente passa para a próxima ocorrência).
 */
export type PaymentResponseDto = {
  transaction: TransactionDetailDto
  pending: TransactionDetailDto | null
}

export type BudgetPeriodDto = 'Mensal' | 'Semestral' | 'Anual'

/** Card de orçamento (1.4): o limite e o uso dele, derivado das transações. */
export type BudgetDto = {
  id: number
  projectId: number
  projectName: string
  period: BudgetPeriodDto
  amount: string
  /** Despesas pagas na janela do orçamento. */
  realized: string
  /** Despesas pendentes na janela. */
  planned: string
  available: string
  income: string
  expenses: string
  balance: string
  overLimit: boolean
}

export type BudgetSearchResponseDto = { month: string; budgets: BudgetDto[] }

export type BudgetInputDto = { projectId: number; amount: string; period: BudgetPeriodDto }

/** Resposta de `GET /today`: a data corrente do backend. */
export type TodayDto = { today: string }

export type AuditActionDto = 'criado' | 'editado' | 'cancelado' | 'reativado' | 'excluido' | 'restaurado' | 'pago'

/** Campo alterado numa edição: dinheiro em decimal, datas ISO e referências pelo nome. */
export type AuditChangeDto = { field: string; from: string | null; to: string | null }

/** Registro do log de auditoria (1.7). */
export type AuditEntryDto = {
  id: number
  /** RFC 3339, com fuso. */
  at: string
  user: { id: number | null; name: string; email: string }
  action: AuditActionDto
  transaction: { id: number; description: string; deleted: boolean }
  reason: string | null
  changes: AuditChangeDto[]
}

/** Resposta de `GET /audit-log/search`; `totals` ignora o filtro de ação. */
export type AuditSearchResponseDto = {
  entries: AuditEntryDto[]
  count: number
  totals: Record<AuditActionDto, number>
}

export type ReportFormatDto = 'csv' | 'xlsx'

export type ReportColumnDto =
  | 'date'
  | 'description'
  | 'type'
  | 'amount'
  | 'category'
  | 'project'
  | 'account'
  | 'partner'
  | 'status'
  | 'attachments'
  | 'recurrence'

/** Corpo de `POST /transactions/export` (contrato 2.5). Listas vazias = sem restrição. */
export type ReportExportInputDto = {
  format: ReportFormatDto
  from?: string
  to?: string
  projectIds?: number[]
  categoryIds?: number[]
  types?: TransactionTypeDto[]
  statuses?: TransactionStatusDto[]
  columns?: ReportColumnDto[]
  includeTotals?: boolean
}
