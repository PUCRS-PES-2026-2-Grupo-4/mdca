import { describe, expect, it } from 'vitest'
import { lerLancamentos, lerProjetos } from './mock-db.ts'
import type { Lancamento } from './types.ts'

/** Cópia literal do array que o mock antigo guardava: a ponte tem que devolver o mesmo. */
type LancamentoAntigo = Omit<Lancamento, 'id' | 'categoriaId' | 'projetoId' | 'contaId' | 'parceiroId' | 'anexos'> & {
  id: string
  anexos: string[]
}

const ANTES_DO_MOCK_SERVER: LancamentoAntigo[] = [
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

/** Desfaz o que a migração para ids acrescentou, para comparar com o array antigo. */
function comoAntes({ id, categoriaId, projetoId, contaId, parceiroId, anexos, ...resto }: Lancamento): LancamentoAntigo {
  void [categoriaId, projetoId, contaId, parceiroId]

  return { ...resto, id: `TXN-${String(id).padStart(4, '0')}`, anexos: anexos.map((anexo) => anexo.nome) }
}

describe('ponte dos lançamentos com o banco do mock server', () => {
  it('devolve exatamente os lançamentos do mock antigo, na mesma ordem', () => {
    expect(lerLancamentos().map(comoAntes)).toEqual(ANTES_DO_MOCK_SERVER)
  })

  it('acrescenta os ids das referências ao lado dos nomes', () => {
    expect(lerLancamentos()[1]).toMatchObject({
      id: 90,
      categoriaId: 1,
      categoria: 'Doações',
      projetoId: 1,
      projeto: 'Reforço Escolar',
      contaId: 1,
      conta: 'Conta Corrente — Banco do Brasil',
      parceiroId: 1,
      parceiro: 'Parceiro A',
    })
    expect(lerLancamentos()[0].parceiroId).toBeUndefined()
  })

  it('lista os projetos na ordem das telas', () => {
    expect(lerProjetos().map((projeto) => projeto.nome)).toEqual([
      'Geral',
      'Reforço Escolar',
      'Futsal Comunitário',
      'Inclusão Digital',
      'Saúde em Movimento',
    ])
  })
})
