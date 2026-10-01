import { describe, expect, it } from 'vitest'
import { listarLancamentos } from './listar-lancamentos.ts'

describe('listagem de lançamentos', () => {
  it('filtra pelo id da categoria e do projeto', async () => {
    const infra = await listarLancamentos({ mes: '2026-08', categoriaIds: [7] })
    expect(infra.map((lancamento) => lancamento.descricao)).toEqual([
      'Licenças SaaS Ferramentas',
      'Servidores AWS — Agosto',
    ])

    const reforco = await listarLancamentos({ mes: '2026-08', projetoIds: [1] })
    expect(reforco).toHaveLength(4)
    expect(reforco.every((lancamento) => lancamento.projeto === 'Reforço Escolar')).toBe(true)
  })

  it('combina os filtros de id com mês, tipo e busca', async () => {
    const resultado = await listarLancamentos({
      mes: '2026-08',
      tipos: ['entrada'],
      categoriaIds: [1, 3],
      busca: 'doacao',
    })

    expect(resultado.map((lancamento) => lancamento.id)).toEqual([77, 90, 83])
  })
})
