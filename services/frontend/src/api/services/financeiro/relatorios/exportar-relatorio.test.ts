import { describe, expect, it } from 'vitest'
import { db } from '../../../../mocks/db.ts'
import { armarFalha } from '../../../../mocks/falhas.ts'
import type { LinhaTransacao } from '../../../../mocks/semente.ts'
import { exportarRelatorio, paraReportExportInput } from './exportar-relatorio.ts'

// O mock gera só CSV: lê as linhas sem o BOM.
async function linhasDoCsv(blob: Blob): Promise<string[]> {
  return (await blob.text()).replace(/^\uFEFF/, '').trimEnd().split('\n')
}

describe('paraReportExportInput', () => {
  it('traduz os filtros da tela para o contrato', () => {
    expect(
      paraReportExportInput({
        formato: 'xlsx',
        de: '2026-08-01',
        ate: '2026-08-31',
        projetoIds: [1],
        categoriaIds: [2, 3],
        tipos: ['entrada'],
        status: ['pago', 'pendente'],
        colunas: ['data', 'descricao', 'recorrencia'],
        incluirTotais: false,
      }),
    ).toEqual({
      format: 'xlsx',
      from: '2026-08-01',
      to: '2026-08-31',
      projectIds: [1],
      categoryIds: [2, 3],
      types: ['entrada'],
      statuses: ['pago', 'pendente'],
      columns: ['date', 'description', 'recurrence'],
      includeTotals: false,
    })
  })
})

describe('exportarRelatorio', () => {
  it('baixa o arquivo com o nome que o servidor sugeriu', async () => {
    const { blob, nome } = await exportarRelatorio({ formato: 'csv' })

    expect(nome).toMatch(/^relatorio-2026-08-25-\d{2}-\d{2}-\d{2}\.csv$/)
    expect(blob.type).toContain('text/csv')
  })

  it('exporta só o que os filtros pedem, nas colunas escolhidas', async () => {
    const { blob } = await exportarRelatorio({
      formato: 'csv',
      de: '2026-08-01',
      ate: '2026-08-31',
      projetoIds: [1],
      status: ['pago'],
      colunas: ['descricao', 'valor', 'parceiro', 'recorrencia'],
      incluirTotais: false,
    })

    expect(await linhasDoCsv(blob)).toEqual([
      'Descrição;Valor;Parceiro;Recorrência',
      'Doação mensal — Parceiro A;15000,00;Parceiro A;Mensal',
      'Edital FNDE — Repasse Agosto;25000,00;;Não',
      'Consultoria pedagógica;8000,00;;Não',
    ])
  })

  it('inclui os totais por categoria e projeto', async () => {
    const { blob } = await exportarRelatorio({
      formato: 'csv',
      de: '2026-08-01',
      ate: '2026-08-31',
      projetoIds: [1],
      status: ['pago'],
      colunas: ['valor'],
      incluirTotais: true,
    })
    const linhas = await linhasDoCsv(blob)

    expect(linhas.slice(5)).toEqual([
      'Categoria;Entradas;Saídas;A receber;A pagar;Saldo',
      'Doações;15000,00;0,00;0,00;0,00;15000,00',
      'Editais;25000,00;0,00;0,00;0,00;25000,00',
      'Serviços;8000,00;0,00;0,00;0,00;8000,00',
      'Total geral;48000,00;0,00;0,00;0,00;48000,00',
      '',
      'Projeto;Entradas;Saídas;A receber;A pagar;Saldo',
      'Reforço Escolar;48000,00;0,00;0,00;0,00;48000,00',
      'Total geral;48000,00;0,00;0,00;0,00;48000,00',
    ])
  })

  // Regressão do relatório de nov/2026 a jan/2027 (Pago + Pendente): o aluguel pago em
  // dezembro e o de janeiro ainda pendente somavam "Saídas 4000.00".
  it('separa pagos de pendentes nos totais e põe sinal e vírgula decimal no valor', async () => {
    const base = db.transacoes.obter(91)!
    const lancar = (dados: Pick<LinhaTransacao, 'description' | 'type' | 'status' | 'amountCents' | 'date' | 'categoryId'>) =>
      db.transacoes.inserir({ ...base, partnerId: null, recurrence: null, cancelReason: null, projectId: 1, accountId: 2, ...dados })
    lancar({ description: 'Doação', type: 'entrada', status: 'pago', amountCents: 80000, date: '2026-11-05', categoryId: 1 })
    lancar({ description: 'Aluguel', type: 'saida', status: 'pago', amountCents: 200000, date: '2026-12-10', categoryId: 9 })
    lancar({ description: 'Rifa', type: 'entrada', status: 'pendente', amountCents: 50000, date: '2027-01-05', categoryId: 5 })
    lancar({ description: 'Aluguel', type: 'saida', status: 'pendente', amountCents: 200000, date: '2027-01-10', categoryId: 9 })
    lancar({ description: 'Oficina', type: 'planejado', status: 'pendente', amountCents: 130000, date: '2027-01-20', categoryId: 10 })

    const { blob } = await exportarRelatorio({
      formato: 'csv',
      de: '2026-11-01',
      ate: '2027-01-31',
      projetoIds: [1],
      status: ['pago', 'pendente'],
      colunas: ['descricao', 'tipo', 'valor', 'status'],
      incluirTotais: true,
    })

    expect(await linhasDoCsv(blob)).toEqual([
      'Descrição;Tipo;Valor;Status',
      'Oficina;Planejado;-1300,00;Pendente',
      'Aluguel;Saída;-2000,00;Pendente',
      'Rifa;Entrada;500,00;Pendente',
      'Aluguel;Saída;-2000,00;Pago',
      'Doação;Entrada;800,00;Pago',
      '',
      'Categoria;Entradas;Saídas;A receber;A pagar;Saldo',
      'Doações;800,00;0,00;0,00;0,00;800,00',
      'Eventos;0,00;0,00;500,00;0,00;0,00',
      'Material;0,00;0,00;0,00;1300,00;0,00',
      'Operações;0,00;2000,00;0,00;2000,00;-2000,00',
      'Total geral;800,00;2000,00;500,00;3300,00;-1200,00',
      '',
      'Projeto;Entradas;Saídas;A receber;A pagar;Saldo',
      'Reforço Escolar;800,00;2000,00;500,00;3300,00;-1200,00',
      'Total geral;800,00;2000,00;500,00;3300,00;-1200,00',
    ])
  })

  it('propaga o erro de validação do servidor', async () => {
    await expect(
      exportarRelatorio({ formato: 'csv', de: '2026-09-01', ate: '2026-08-01' }),
    ).rejects.toMatchObject({ status: 400, message: 'from não pode ser posterior a to.' })
  })

  it('propaga a falha do servidor com a mensagem dele', async () => {
    armarFalha({ metodo: 'POST', caminho: '/transactions/export', status: 500, mensagem: 'fora do ar', vezes: 1 })

    await expect(exportarRelatorio({ formato: 'xlsx' })).rejects.toMatchObject({ status: 500, message: 'fora do ar' })
  })
})
