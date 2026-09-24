import type { Lancamento, NovoLancamento } from './types.ts'

/** O "hoje" do mock: o protótipo se passa em 25/08/2026. Sai junto com o mock. */
export const HOJE_MOCK = '2026-08-25'

/**
 * TEMPORÁRIO: banco em memória enquanto o financial-service não expõe
 * `/financeiro/lancamentos`. Só os arquivos desta pasta conhecem este mock;
 * quando a API existir, some daqui e o resto do app não muda.
 */
const LANCAMENTOS: Lancamento[] = [
  { id: 'TXN-0091', descricao: 'Contrato Dev — Sprint 14', tipo: 'saida', valor: 28500, data: '2026-08-22', categoria: 'Pessoal', projeto: 'Inclusão Digital', conta: 'Conta Corrente — Banco do Brasil', anexos: ['NF-2891.pdf'], recorrente: false, status: 'pago' },
  { id: 'TXN-0090', descricao: 'Doação mensal — Parceiro A', tipo: 'entrada', valor: 15000, data: '2026-08-20', categoria: 'Doações', projeto: 'Reforço Escolar', conta: 'Conta Corrente — Banco do Brasil', parceiro: 'Parceiro A', anexos: ['comprovante-pix.png'], recorrente: true, frequencia: 'mensal', fimRecorrencia: { modo: 'nunca' }, status: 'pago' },
  { id: 'TXN-0089', descricao: 'Licenças SaaS Ferramentas', tipo: 'saida', valor: 4320, data: '2026-08-18', categoria: 'Infra', projeto: 'Geral', conta: 'Conta PJ — Sicredi', anexos: [], recorrente: true, frequencia: 'mensal', fimRecorrencia: { modo: 'nunca' }, status: 'pago' },
  { id: 'TXN-0088', descricao: 'Patrocínio Projeto Futsal', tipo: 'entrada', valor: 42000, data: '2026-08-15', categoria: 'Patrocínio', projeto: 'Futsal Comunitário', conta: 'Conta Corrente — Banco do Brasil', parceiro: 'Empresa Beta Ltda', anexos: ['contrato-pat.pdf'], recorrente: false, status: 'pago' },
  { id: 'TXN-0087', descricao: 'Servidores AWS — Agosto', tipo: 'saida', valor: 9870, data: '2026-08-12', categoria: 'Infra', projeto: 'Geral', conta: 'Conta PJ — Sicredi', anexos: [], recorrente: true, frequencia: 'mensal', fimRecorrencia: { modo: 'nunca' }, status: 'pago' },
  { id: 'TXN-0086', descricao: 'Consultoria pedagógica', tipo: 'entrada', valor: 8000, data: '2026-08-08', categoria: 'Serviços', projeto: 'Reforço Escolar', conta: 'Conta Corrente — Banco do Brasil', anexos: ['NF-1234.pdf'], recorrente: false, status: 'pago' },
  { id: 'TXN-0085', descricao: 'Material didático Q3', tipo: 'planejado', valor: 5600, data: '2026-08-30', categoria: 'Material', projeto: 'Reforço Escolar', conta: 'Caixa físico', anexos: [], recorrente: false, status: 'pendente' },
  { id: 'TXN-0084', descricao: 'Uniformes — Futsal', tipo: 'planejado', valor: 3200, data: '2026-08-28', categoria: 'Operações', projeto: 'Futsal Comunitário', conta: 'Caixa físico', anexos: [], recorrente: false, status: 'pendente' },
  { id: 'TXN-0083', descricao: 'Doação semanal — Igreja São José', tipo: 'entrada', valor: 1200, data: '2026-08-05', categoria: 'Doações', projeto: 'Geral', conta: 'Poupança — Caixa', parceiro: 'Igreja São José', anexos: [], recorrente: true, frequencia: 'semanal', fimRecorrencia: { modo: 'nunca' }, status: 'pago' },
  { id: 'TXN-0082', descricao: 'Aluguel da sede — Agosto', tipo: 'saida', valor: 3200, data: '2026-08-01', categoria: 'Operações', projeto: 'Geral', conta: 'Conta Corrente — Banco do Brasil', anexos: [], recorrente: true, frequencia: 'mensal', fimRecorrencia: { modo: 'nunca' }, status: 'pago' },
  { id: 'TXN-0081', descricao: 'Campanha de captação', tipo: 'saida', valor: 2800, data: '2026-08-14', categoria: 'Marketing', projeto: 'Geral', conta: 'Conta PJ — Sicredi', anexos: [], recorrente: false, status: 'cancelado', motivo: 'Campanha adiada para setembro' },
  { id: 'TXN-0080', descricao: 'Edital FNDE — Repasse Agosto', tipo: 'entrada', valor: 25000, data: '2026-08-10', categoria: 'Editais', projeto: 'Reforço Escolar', conta: 'Conta Corrente — Banco do Brasil', anexos: ['extrato-edital.pdf'], recorrente: false, status: 'pago' },
  { id: 'TXN-0079', descricao: 'Folha de pagamento — Agosto', tipo: 'saida', valor: 32000, data: '2026-08-05', categoria: 'Pessoal', projeto: 'Geral', conta: 'Conta Corrente — Banco do Brasil', anexos: [], recorrente: true, frequencia: 'mensal', fimRecorrencia: { modo: 'nunca' }, status: 'pendente' },
  { id: 'TXN-0078', descricao: 'Oficina de teatro — Materiais', tipo: 'planejado', valor: 1800, data: '2026-08-26', categoria: 'Material', projeto: 'Saúde em Movimento', conta: 'Caixa físico', anexos: [], recorrente: false, status: 'pendente' },
  { id: 'TXN-0077', descricao: 'Doação — Instituto Horizonte', tipo: 'entrada', valor: 8000, data: '2026-08-24', categoria: 'Doações', projeto: 'Inclusão Digital', conta: 'Poupança — Caixa', parceiro: 'Instituto Horizonte', anexos: [], recorrente: false, status: 'pendente' },
  { id: 'TXN-0076', descricao: 'Folha de pagamento — Julho', tipo: 'saida', valor: 32000, data: '2026-07-05', categoria: 'Pessoal', projeto: 'Geral', conta: 'Conta Corrente — Banco do Brasil', anexos: [], recorrente: true, frequencia: 'mensal', fimRecorrencia: { modo: 'nunca' }, status: 'pago' },
  { id: 'TXN-0075', descricao: 'Edital FNDE — Repasse Julho', tipo: 'entrada', valor: 25000, data: '2026-07-10', categoria: 'Editais', projeto: 'Reforço Escolar', conta: 'Conta Corrente — Banco do Brasil', anexos: ['extrato-edital.pdf'], recorrente: false, status: 'pago' },
  { id: 'TXN-0074', descricao: 'Marketing institucional', tipo: 'saida', valor: 2800, data: '2026-07-18', categoria: 'Marketing', projeto: 'Geral', conta: 'Conta PJ — Sicredi', anexos: [], recorrente: false, status: 'pago' },
  { id: 'TXN-0073', descricao: 'Aluguel da sede — Setembro', tipo: 'saida', valor: 3200, data: '2026-09-01', categoria: 'Operações', projeto: 'Geral', conta: 'Conta Corrente — Banco do Brasil', anexos: [], recorrente: true, frequencia: 'mensal', fimRecorrencia: { modo: 'nunca' }, status: 'pendente' },
  { id: 'TXN-0072', descricao: 'Doação — Instituto Horizonte', tipo: 'entrada', valor: 8000, data: '2026-09-05', categoria: 'Doações', projeto: 'Reforço Escolar', conta: 'Poupança — Caixa', parceiro: 'Instituto Horizonte', anexos: [], recorrente: true, frequencia: 'mensal', fimRecorrencia: { modo: 'nunca' }, status: 'pendente' },
  { id: 'TXN-0071', descricao: 'Material escolar Q4', tipo: 'planejado', valor: 4500, data: '2026-09-25', categoria: 'Material', projeto: 'Reforço Escolar', conta: 'Caixa físico', anexos: [], recorrente: false, status: 'pendente' },
]

let sequencia = 92

export function proximoId(): string {
  sequencia += 1

  return `TXN-${String(sequencia).padStart(4, '0')}`
}

export function lerLancamentos(): Lancamento[] {
  return LANCAMENTOS.map((lancamento) => ({ ...lancamento }))
}

export function inserirLancamento(dados: NovoLancamento): Lancamento {
  const lancamento: Lancamento = { id: proximoId(), ...dados }
  LANCAMENTOS.unshift(lancamento)

  return { ...lancamento }
}

export function substituirLancamento(id: string, dados: Partial<Lancamento>): Lancamento {
  const indice = LANCAMENTOS.findIndex((lancamento) => lancamento.id === id)
  if (indice < 0) throw new Error(`Lançamento ${id} não encontrado.`)

  LANCAMENTOS[indice] = { ...LANCAMENTOS[indice], ...dados }

  return { ...LANCAMENTOS[indice] }
}

export function removerLancamento(id: string): void {
  const indice = LANCAMENTOS.findIndex((lancamento) => lancamento.id === id)
  if (indice >= 0) LANCAMENTOS.splice(indice, 1)
}

/** Simula a latência de rede, para os estados de carregamento aparecerem. */
export function simularLatencia(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
