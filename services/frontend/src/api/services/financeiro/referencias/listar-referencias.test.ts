import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../client/index.ts'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { criarCategoria } from './criar-categoria.ts'
import { categoriasQueryOptions, listarCategorias } from './listar-categorias.ts'
import { listarContas } from './listar-contas.ts'
import { listarParceiros } from './listar-parceiros.ts'
import { listarProjetos, projetosQueryOptions } from './listar-projetos.ts'

describe('services de referência do financeiro', () => {
  it('categorias vêm com o tipo (receita ou despesa)', async () => {
    const categorias = await listarCategorias()

    expect(categorias).toHaveLength(10)
    expect(categorias[0]).toEqual({ id: 1, nome: 'Doações', tipo: 'receita' })
    expect(categorias[5]).toEqual({ id: 6, nome: 'Pessoal', tipo: 'despesa' })
  })

  it('contas vêm com o projeto; parceiros e projetos, como { id, nome }', async () => {
    expect((await listarContas())[3]).toEqual({ id: 4, nome: 'Caixa físico', projetoId: 5 })
    expect((await listarParceiros())[0]).toEqual({ id: 1, nome: 'Parceiro A' })
    expect((await listarProjetos())[0]).toEqual({ id: 5, nome: 'Geral' })
  })

  it('cria categoria com o tipo pedido e repassa o 409 de nome repetido', async () => {
    expect(await criarCategoria({ nome: ' Bolsas ', tipo: 'receita' })).toEqual({ id: 11, nome: 'Bolsas', tipo: 'receita' })
    expect((await listarCategorias()).at(-1)).toEqual({ id: 11, nome: 'Bolsas', tipo: 'receita' })

    await expect(criarCategoria({ nome: 'Bolsas', tipo: 'receita' })).rejects.toMatchObject({
      status: 409,
      message: 'já existe uma categoria com esse nome',
    })
  })

  it('ficam em chaves próprias, fora da invalidação das mutations, e com validade longa', () => {
    expect(categoriasQueryOptions().queryKey).toEqual(['financeiro', 'referencias', 'categorias'])
    expect(projetosQueryOptions().queryKey).toEqual(['financeiro', 'referencias', 'projetos'])
    expect(categoriasQueryOptions().staleTime).toBe(30 * 60 * 1000)
  })

  it('repassam o erro da API', async () => {
    armarFalha({ metodo: 'GET', caminho: '/accounts', status: 500, mensagem: 'banco fora do ar' })

    await expect(listarContas()).rejects.toMatchObject({ status: 500, message: 'banco fora do ar' })
    await expect(listarContas()).rejects.toBeInstanceOf(ApiError)
  })
})
