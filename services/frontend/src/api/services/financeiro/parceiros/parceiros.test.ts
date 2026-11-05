import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../client/index.ts'
import { formatarMoeda } from '../../../../lib/format.ts'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { criarParceiro } from './criar-parceiro.ts'
import { listarParceirosDaPagina, parceirosDaPaginaQueryOptions } from './listar-parceiros.ts'

describe('services da tela de Parceiros', () => {
  it('converte o parceiro da página para o tipo da tela', async () => {
    const [parceiro] = await listarParceirosDaPagina()

    expect(parceiro).toEqual({
      id: 1,
      nome: 'Parceiro A',
      recorrente: true,
      tipo: 'Empresa',
      total: formatarMoeda(15000),
      contribuicoes: 1,
      ultima: '20/08/2026',
      projetos: 'Reforço Escolar',
      email: 'contato@parceiroa.org.br',
      telefone: '(11) 4002-8922',
      contribuicoesPorMes: [
        { mes: 'mar.', valor: 0 },
        { mes: 'abr.', valor: 0 },
        { mes: 'mai.', valor: 0 },
        { mes: 'jun.', valor: 0 },
        { mes: 'jul.', valor: 0 },
        { mes: 'ago.', valor: 15000 },
      ],
      historico: [
        {
          data: '20/08/2026',
          descricao: 'Doação mensal — Parceiro A',
          valor: formatarMoeda(15000),
        },
      ],
    })
  })

  it('sem contribuições, deixa os campos vazios legíveis', async () => {
    const parceiros = await listarParceirosDaPagina()
    const maria = parceiros.find((parceiro) => parceiro.id === 5)

    expect(maria).toMatchObject({
      total: formatarMoeda(0),
      contribuicoes: 0,
      ultima: '—',
      projetos: '—',
      historico: [],
    })
  })

  it('cria o parceiro com apenas o nome e o devolve no formato da tela', async () => {
    expect(await criarParceiro({ nome: '  Novo Parceiro  ' })).toEqual({
      id: 6,
      nome: 'Novo Parceiro',
    })
    expect((await listarParceirosDaPagina()).at(-1)).toMatchObject({
      id: 6,
      nome: 'Novo Parceiro',
      tipo: 'Outro',
      total: formatarMoeda(0),
    })
  })

  it('repassa o 409 de nome repetido', async () => {
    await expect(criarParceiro({ nome: 'Parceiro A' })).rejects.toMatchObject({
      status: 409,
      message: 'já existe um parceiro com esse nome',
    })
  })

  it('usa a chave da página, que a invalidação do financeiro alcança', () => {
    expect(parceirosDaPaginaQueryOptions().queryKey).toEqual(['financeiro', 'parceiros'])
  })

  it('repassa o erro da API', async () => {
    armarFalha({ metodo: 'GET', caminho: '/pages/parceiros', status: 500, mensagem: 'banco fora do ar' })

    await expect(listarParceirosDaPagina()).rejects.toMatchObject({ status: 500, message: 'banco fora do ar' })
    await expect(listarParceirosDaPagina()).rejects.toBeInstanceOf(ApiError)
  })
})
