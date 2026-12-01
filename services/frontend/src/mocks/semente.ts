/**
 * Dados iniciais do mock server.
 *
 * As linhas usam o vocabulário do contrato (`docs/api/financeiro-rotas.md`), como se
 * fossem as tabelas do financial-service: ids numéricos, FKs por id e dinheiro em
 * centavos inteiros (o backend guarda NUMERIC(14,2)).
 */
export type TipoDeTransacao = 'entrada' | 'saida' | 'planejado'
export type StatusDeTransacao = 'pago' | 'pendente' | 'cancelado'
export type PeriodoDeOrcamento = 'Mensal' | 'Semestral' | 'Anual'

export type LinhaCategoria = { id: number; name: string; kind: 'receita' | 'despesa' }
export type LinhaReferencia = { id: number; name: string }
export type LinhaParceiro = LinhaReferencia & { type: string; email: string; phone: string }
export type LinhaConta = LinhaReferencia & { projectId: number; bank: string; agency: string; number: string }

export type LinhaRecorrencia = {
  frequency: 'mensal' | 'quinzenal' | 'semanal'
  end: { mode: 'nunca' | 'ocorrencias' | 'data'; value?: string }
}

export type LinhaTransacao = {
  id: number
  description: string
  type: TipoDeTransacao
  status: StatusDeTransacao
  amountCents: number
  /** ISO aaaa-mm-dd */
  date: string
  categoryId: number
  projectId: number
  accountId: number
  partnerId: number | null
  notes: string
  recurrence: LinhaRecorrencia | null
  cancelReason: string | null
}

export type AcaoDeAuditoria = 'criado' | 'editado' | 'cancelado' | 'reativado' | 'excluido' | 'restaurado' | 'pago'

/** Campo alterado numa edição, com os valores já como o contrato manda (nomes, não ids). */
export type MudancaDeAuditoria = { field: string; from: string | null; to: string | null }

/** Registro do log de auditoria (contrato 1.7). Guarda quem fez como estava no momento. */
export type LinhaAuditoria = {
  id: number
  /** RFC 3339, com fuso. */
  at: string
  userId: number | null
  userName: string
  userEmail: string
  action: AcaoDeAuditoria
  transactionId: number
  /** Descrição do lançamento quando a ação aconteceu. */
  description: string
  reason: string | null
  changes: MudancaDeAuditoria[]
}

export type LinhaAnexo = { id: number; transactionId: number; name: string; url: string }

export type LinhaOrcamento = {
  id: number
  projectId: number
  amountCents: number
  period: PeriodoDeOrcamento
}

export const CATEGORIAS: LinhaCategoria[] = [
  { id: 1, name: 'Doações', kind: 'receita' },
  { id: 2, name: 'Patrocínio', kind: 'receita' },
  { id: 3, name: 'Editais', kind: 'receita' },
  { id: 4, name: 'Serviços', kind: 'receita' },
  { id: 5, name: 'Eventos', kind: 'receita' },
  { id: 6, name: 'Pessoal', kind: 'despesa' },
  { id: 7, name: 'Infra', kind: 'despesa' },
  { id: 8, name: 'Marketing', kind: 'despesa' },
  { id: 9, name: 'Operações', kind: 'despesa' },
  { id: 10, name: 'Material', kind: 'despesa' },
]

/** "Geral" vem primeiro, como nas telas; os ids 1 a 4 casam com os exemplos do contrato. */
export const PROJETOS: LinhaReferencia[] = [
  { id: 5, name: 'Geral' },
  { id: 1, name: 'Reforço Escolar' },
  { id: 2, name: 'Futsal Comunitário' },
  { id: 3, name: 'Inclusão Digital' },
  { id: 4, name: 'Saúde em Movimento' },
]

/**
 * Cada conta é de um projeto, e todo lançamento da semente usa uma conta do próprio
 * projeto, como o backend exige. O lookup `GET /accounts` devolve só `{ id, name }`.
 * A conta 1 é do Geral, o primeiro projeto do lookup: é o par que o formulário de
 * lançamento já vem preenchido.
 */
export const CONTAS: LinhaConta[] = [
  { id: 1, name: 'Conta Corrente — Banco do Brasil', projectId: 5, bank: 'Banco do Brasil', agency: '1234-5', number: '67890-1' },
  { id: 2, name: 'Poupança — Caixa', projectId: 1, bank: 'Caixa Econômica Federal', agency: '0456', number: '00012345-6' },
  { id: 3, name: 'Conta PJ — Sicredi', projectId: 5, bank: 'Sicredi', agency: '0101', number: '55555-0' },
  { id: 4, name: 'Caixa físico', projectId: 5, bank: 'Caixa interno', agency: '0000', number: '0001' },
  { id: 5, name: 'Conta Corrente — Sicoob', projectId: 2, bank: 'Sicoob', agency: '3021', number: '44210-7' },
  { id: 6, name: 'Caixa da unidade', projectId: 4, bank: 'Caixa interno', agency: '0000', number: '0002' },
  { id: 7, name: 'Conta Corrente — Banrisul', projectId: 3, bank: 'Banrisul', agency: '0870', number: '06.123456.0-8' },
]

export const PARCEIROS: LinhaParceiro[] = [
  {
    id: 1,
    name: 'Parceiro A',
    type: 'Empresa',
    email: 'contato@parceiroa.org.br',
    phone: '(11) 4002-8922',
  },
  {
    id: 2,
    name: 'Igreja São José',
    type: 'Igreja',
    email: 'secretaria@igrejasaojose.org.br',
    phone: '(11) 3222-1010',
  },
  {
    id: 3,
    name: 'Empresa Beta Ltda',
    type: 'Empresa',
    email: 'financeiro@empresabeta.com.br',
    phone: '(11) 3030-4040',
  },
  {
    id: 4,
    name: 'Instituto Horizonte',
    type: 'ONG',
    email: 'contato@institutohorizonte.org.br',
    phone: '(21) 2525-6060',
  },
  {
    id: 5,
    name: 'Maria Oliveira (PF)',
    type: 'Pessoa física',
    email: 'maria.oliveira@email.com',
    phone: '(11) 98888-7777',
  },
]

const MENSAL: LinhaRecorrencia = { frequency: 'mensal', end: { mode: 'nunca' } }
const SEMANAL: LinhaRecorrencia = { frequency: 'semanal', end: { mode: 'nunca' } }

type Extras = Partial<Pick<LinhaTransacao, 'partnerId' | 'recurrence' | 'cancelReason'>>

function transacao(
  id: number,
  description: string,
  type: TipoDeTransacao,
  reais: number,
  date: string,
  categoryId: number,
  projectId: number,
  accountId: number,
  status: StatusDeTransacao,
  extras: Extras = {},
): LinhaTransacao {
  return {
    id,
    description,
    type,
    status,
    amountCents: Math.round(reais * 100),
    date,
    categoryId,
    projectId,
    accountId,
    partnerId: null,
    notes: '',
    recurrence: null,
    cancelReason: null,
    ...extras,
  }
}

/** Mais novo primeiro: é a ordem de desempate das telas quando as datas coincidem. */
export const TRANSACOES: LinhaTransacao[] = [
  transacao(91, 'Contrato Dev — Sprint 14', 'saida', 28500, '2026-08-22', 6, 3, 7, 'pago'),
  transacao(90, 'Doação mensal — Parceiro A', 'entrada', 15000, '2026-08-20', 1, 1, 2, 'pago', { partnerId: 1, recurrence: MENSAL }),
  transacao(89, 'Licenças SaaS Ferramentas', 'saida', 4320, '2026-08-18', 7, 5, 3, 'pago', { recurrence: MENSAL }),
  transacao(88, 'Patrocínio Projeto Futsal', 'entrada', 42000, '2026-08-15', 2, 2, 5, 'pago', { partnerId: 3 }),
  transacao(87, 'Servidores AWS — Agosto', 'saida', 9870, '2026-08-12', 7, 5, 3, 'pago', { recurrence: MENSAL }),
  transacao(86, 'Consultoria pedagógica', 'entrada', 8000, '2026-08-08', 4, 1, 2, 'pago'),
  transacao(85, 'Material didático Q3', 'planejado', 5600, '2026-08-30', 10, 1, 2, 'pendente'),
  transacao(84, 'Uniformes — Futsal', 'planejado', 3200, '2026-08-28', 9, 2, 5, 'pendente'),
  transacao(83, 'Doação semanal — Igreja São José', 'entrada', 1200, '2026-08-05', 1, 5, 4, 'pago', { partnerId: 2, recurrence: SEMANAL }),
  transacao(82, 'Aluguel da sede — Agosto', 'saida', 3200, '2026-08-01', 9, 5, 1, 'pago', { recurrence: MENSAL }),
  transacao(81, 'Campanha de captação', 'saida', 2800, '2026-08-14', 8, 5, 4, 'cancelado', { cancelReason: 'Campanha adiada para setembro' }),
  transacao(80, 'Edital FNDE — Repasse Agosto', 'entrada', 25000, '2026-08-10', 3, 1, 2, 'pago'),
  transacao(79, 'Folha de pagamento — Agosto', 'saida', 32000, '2026-08-05', 6, 5, 1, 'pendente', { recurrence: MENSAL }),
  transacao(78, 'Oficina de teatro — Materiais', 'planejado', 1800, '2026-08-26', 10, 4, 6, 'pendente'),
  transacao(77, 'Doação — Instituto Horizonte', 'entrada', 8000, '2026-08-24', 1, 3, 7, 'pendente', { partnerId: 4 }),
  transacao(76, 'Folha de pagamento — Julho', 'saida', 32000, '2026-07-05', 6, 5, 1, 'pago', { recurrence: MENSAL }),
  transacao(75, 'Edital FNDE — Repasse Julho', 'entrada', 25000, '2026-07-10', 3, 1, 2, 'pago'),
  transacao(74, 'Marketing institucional', 'saida', 2800, '2026-07-18', 8, 5, 3, 'pago'),
  transacao(73, 'Aluguel da sede — Setembro', 'saida', 3200, '2026-09-01', 9, 5, 1, 'pendente', { recurrence: MENSAL }),
  transacao(72, 'Doação — Instituto Horizonte', 'entrada', 8000, '2026-09-05', 1, 1, 2, 'pendente', { partnerId: 4, recurrence: MENSAL }),
  transacao(71, 'Material escolar Q4', 'planejado', 4500, '2026-09-25', 10, 1, 2, 'pendente'),
]

/** O id 92 fica vago, como no mock antigo: o primeiro lançamento criado é o 93. */
export const PROXIMO_ID_DE_TRANSACAO = 93

/** Enquanto não existe upload de verdade, os anexos da semente não têm conteúdo. */
export const ANEXOS: LinhaAnexo[] = [
  { id: 1, transactionId: 91, name: 'NF-2891.pdf', url: '' },
  { id: 2, transactionId: 90, name: 'comprovante-pix.png', url: '' },
  { id: 3, transactionId: 88, name: 'contrato-pat.pdf', url: '' },
  { id: 4, transactionId: 86, name: 'NF-1234.pdf', url: '' },
  { id: 5, transactionId: 80, name: 'extrato-edital.pdf', url: '' },
  { id: 6, transactionId: 75, name: 'extrato-edital.pdf', url: '' },
]

export const ORCAMENTOS: LinhaOrcamento[] = [
  { id: 1, projectId: 1, amountCents: 5_000_000, period: 'Mensal' },
  { id: 2, projectId: 2, amountCents: 3_000_000, period: 'Mensal' },
  { id: 3, projectId: 3, amountCents: 4_000_000, period: 'Mensal' },
  { id: 4, projectId: 4, amountCents: 2_500_000, period: 'Mensal' },
]

/** Lançamentos excluídos (a exclusão não apaga: guarda para poder restaurar pela Auditoria). */
export const TRANSACOES_EXCLUIDAS: LinhaTransacao[] = [
  transacao(70, 'Coffee break — Reunião de parceiros', 'saida', 350, '2026-08-11', 8, 5, 3, 'pago'),
]

const FINANCEIRO = { userId: 2, userName: 'financeiro', userEmail: 'financeiro@mdca.org' }
const ADMIN = { userId: 1, userName: 'admin', userEmail: 'admin@mdca.org' }

/** Mais novo primeiro, como a busca devolve. */
export const AUDITORIA: LinhaAuditoria[] = [
  { id: 6, at: '2026-08-22T10:12:00-03:00', ...FINANCEIRO, action: 'criado', transactionId: 91, description: 'Contrato Dev — Sprint 14', reason: null, changes: [] },
  { id: 5, at: '2026-08-18T16:40:00-03:00', ...FINANCEIRO, action: 'editado', transactionId: 89, description: 'Licenças SaaS Ferramentas', reason: null, changes: [{ field: 'amount', from: '4100.00', to: '4320.00' }] },
  { id: 4, at: '2026-08-14T09:05:00-03:00', ...ADMIN, action: 'cancelado', transactionId: 81, description: 'Campanha de captação', reason: 'Campanha adiada para setembro', changes: [] },
  { id: 3, at: '2026-08-11T11:20:00-03:00', ...FINANCEIRO, action: 'excluido', transactionId: 70, description: 'Coffee break — Reunião de parceiros', reason: 'Lançado em duplicidade', changes: [] },
  { id: 2, at: '2026-08-10T15:30:00-03:00', ...FINANCEIRO, action: 'pago', transactionId: 80, description: 'Edital FNDE — Repasse Agosto', reason: null, changes: [] },
  { id: 1, at: '2026-08-07T14:00:00-03:00', ...ADMIN, action: 'criado', transactionId: 85, description: 'Material didático Q3', reason: null, changes: [] },
]
