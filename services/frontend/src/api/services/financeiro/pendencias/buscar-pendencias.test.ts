import { describe, expect, it } from 'vitest'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { buscarPendencias, paraBuscaDePendencias, pendenciasQueryOptions } from './buscar-pendencias.ts'

describe('buscarPendencias', () => {
  it('converte a resposta do contrato para o tipo da tela', async () => {
    const busca = await buscarPendencias({ periodo: '30d' })

    expect(busca.hoje).toBe('2026-08-25')
    expect(busca.total).toBe(7)
    expect(busca.grupos[0]).toMatchObject({ chave: 'atrasadas', atrasadas: true })
    expect(busca.grupos[0].itens[0]).toMatchObject({ id: 79, descricao: 'Folha de pagamento — Agosto', valor: 32000 })
    expect(busca.grupos[1]).toMatchObject({ chave: '2026-08-26', atrasadas: false })
    expect(busca.metricas).toEqual({ saldoAtual: 35510, aReceber: 16000, aPagar: 45800, saldoProjetado30d: -19480 })
    expect(busca.projecao).toEqual([
      { marco: 'atrasadas', saldo: 11510 },
      { marco: 'hoje', saldo: 11510 },
      { marco: '+7d', saldo: -1090 },
      { marco: '+14d', saldo: -23890 },
      { marco: '+30d', saldo: -19480 },
    ])
  })

  it('manda o período e o projeto na query', async () => {
    const reforco = await buscarPendencias({ periodo: 'todas', projetoIds: [1] })
    const semProjeto = await buscarPendencias({ periodo: 'atrasadas', projetoIds: [] })

    expect(reforco.total).toBe(3)
    expect(reforco.metricas.saldoAtual).toBe(73000)
    expect(semProjeto.total).toBe(2)
  })

  it('aceita datas em RFC 3339, como o Go serializa', () => {
    const busca = paraBuscaDePendencias({
      today: '2026-08-25T00:00:00Z',
      total: 0,
      groups: [{ key: '2026-08-26T00:00:00Z', items: [] }],
      metrics: { currentBalance: '0.00', receivable: '0.00', payable: '0.00', projectedBalance30d: '0.00' },
      projection: [],
    })

    expect(busca.hoje).toBe('2026-08-25')
    expect(busca.grupos[0]).toEqual({ chave: '2026-08-26', atrasadas: false, itens: [] })
  })

  it('propaga o erro do servidor', async () => {
    armarFalha({ metodo: 'GET', caminho: '/transactions/pending/search', status: 500, vezes: 1 })

    await expect(buscarPendencias({ periodo: '30d' })).rejects.toMatchObject({ status: 500 })
  })

  it('a chave da query inclui os filtros e fica sob "financeiro"', () => {
    expect(pendenciasQueryOptions({ periodo: '7d', projetoIds: [4] }).queryKey).toEqual([
      'financeiro',
      'pendencias',
      { periodo: '7d', projetoIds: [4] },
    ])
  })
})
