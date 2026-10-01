import { describe, expect, it } from 'vitest'
import {
  inserirLancamento,
  lerLancamentos,
  lerProjetos,
  removerLancamento,
  substituirLancamento,
} from './mock-db.ts'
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

  it('cria no início da lista, com o próximo id', () => {
    const criado = inserirLancamento({
      descricao: 'Rifa beneficente',
      tipo: 'entrada',
      valor: 1234.56,
      data: '2026-08-25',
      categoriaId: 5,
      projetoId: 5,
      contaId: 4,
      parceiroId: 5,
      recorrente: true,
      frequencia: 'quinzenal',
      fimRecorrencia: { modo: 'ocorrencias', valor: '6' },
      status: 'pago',
    })

    expect(criado).toEqual({
      id: 93,
      descricao: 'Rifa beneficente',
      tipo: 'entrada',
      valor: 1234.56,
      data: '2026-08-25',
      categoriaId: 5,
      categoria: 'Eventos',
      projetoId: 5,
      projeto: 'Geral',
      contaId: 4,
      conta: 'Caixa físico',
      parceiroId: 5,
      parceiro: 'Maria Oliveira (PF)',
      anexos: [],
      recorrente: true,
      frequencia: 'quinzenal',
      fimRecorrencia: { modo: 'ocorrencias', valor: '6' },
      status: 'pago',
    })
    expect(lerLancamentos()[0]).toEqual(criado)
    expect(lerLancamentos()).toHaveLength(22)
  })

  it('cancela e reativa mexendo só no status e no motivo', () => {
    const cancelado = substituirLancamento(91, { status: 'cancelado', motivo: 'duplicidade' })
    expect(cancelado).toMatchObject({ status: 'cancelado', motivo: 'duplicidade', valor: 28500 })
    expect(cancelado.anexos).toEqual([{ id: 1, nome: 'NF-2891.pdf', url: '' }])

    const reativado = substituirLancamento(91, { status: 'pendente', motivo: undefined })
    expect(reativado.status).toBe('pendente')
    expect(reativado.motivo).toBeUndefined()
  })

  it('edita trocando referências, sem mexer nos anexos', () => {
    const editado = substituirLancamento(91, {
      projetoId: 5,
      parceiroId: 2,
      valor: 100.1,
      recorrente: false,
    })

    expect(editado).toMatchObject({
      projetoId: 5,
      projeto: 'Geral',
      parceiroId: 2,
      parceiro: 'Igreja São José',
      valor: 100.1,
      anexos: [{ id: 1, nome: 'NF-2891.pdf', url: '' }],
    })
  })

  it('tira o parceiro quando o formulário manda sem ele', () => {
    expect(substituirLancamento(90, { parceiroId: undefined })).not.toHaveProperty('parceiroId')
  })

  it('acusa lançamento que não existe', () => {
    expect(() => substituirLancamento(9999, { status: 'pago' })).toThrow('não encontrado')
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

  it('remove o lançamento', () => {
    removerLancamento(91)

    expect(lerLancamentos().map((lancamento) => lancamento.id)).not.toContain(91)
    expect(lerLancamentos()).toHaveLength(20)
  })
})
