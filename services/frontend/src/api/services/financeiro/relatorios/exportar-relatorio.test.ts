import { describe, expect, it } from 'vitest'
import { armarFalha } from '../../../../mocks/falhas.ts'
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
      'Descrição,Valor,Parceiro,Recorrência',
      'Doação mensal — Parceiro A,15000.00,Parceiro A,Mensal',
      'Edital FNDE — Repasse Agosto,25000.00,,Não',
      'Consultoria pedagógica,8000.00,,Não',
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
      'Categoria,Entradas,Saídas,Planejado,Saldo',
      'Doações,15000.00,0.00,0.00,15000.00',
      'Editais,25000.00,0.00,0.00,25000.00',
      'Serviços,8000.00,0.00,0.00,8000.00',
      'Total geral,48000.00,0.00,0.00,48000.00',
      '',
      'Projeto,Entradas,Saídas,Planejado,Saldo',
      'Reforço Escolar,48000.00,0.00,0.00,48000.00',
      'Total geral,48000.00,0.00,0.00,48000.00',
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
