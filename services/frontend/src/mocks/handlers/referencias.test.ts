import { describe, expect, it } from 'vitest'
import { armarFalha } from '../falhas.ts'
import { definirHoje } from '../relogio.ts'

const BASE = 'http://localhost/api/financeiro'

async function pedir(caminho: string) {
  const resposta = await fetch(`${BASE}${caminho}`)

  return { status: resposta.status, corpo: await resposta.json() }
}

describe('mock server: rotas de referência (contrato 1.5)', () => {
  it('GET /categories devolve id, name e kind, receitas primeiro', async () => {
    const { status, corpo } = await pedir('/categories')

    expect(status).toBe(200)
    expect(corpo).toHaveLength(10)
    expect(corpo[0]).toEqual({ id: 1, name: 'Doações', kind: 'receita' })
    expect(corpo.filter((categoria: { kind: string }) => categoria.kind === 'receita')).toHaveLength(5)
    expect(corpo.at(-1)).toEqual({ id: 10, name: 'Material', kind: 'despesa' })
  })

  it('GET /accounts devolve { id, name, projectId }; /partners e /projects, { id, name }', async () => {
    const contas = await pedir('/accounts')
    const parceiros = await pedir('/partners')
    const projetos = await pedir('/projects')

    expect(contas.corpo).toHaveLength(7)
    expect(contas.corpo[0]).toEqual({ id: 1, name: 'Conta Corrente — Banco do Brasil', projectId: 5 })
    expect(parceiros.corpo).toHaveLength(5)
    expect(parceiros.corpo[3]).toEqual({ id: 4, name: 'Instituto Horizonte' })
    expect(projetos.corpo.map((projeto: { name: string }) => projeto.name)).toEqual([
      'Geral',
      'Reforço Escolar',
      'Futsal Comunitário',
      'Inclusão Digital',
      'Saúde em Movimento',
    ])
  })

  it('GET /today devolve a data do relógio do mock', async () => {
    expect(await pedir('/today')).toEqual({ status: 200, corpo: { today: '2026-08-25' } })

    definirHoje('2026-12-31')
    expect((await pedir('/today')).corpo).toEqual({ today: '2026-12-31' })
    // As outras rotas seguem o mesmo relógio.
    expect((await pedir('/pages/visao-geral')).corpo.month).toBe('2026-12')
    expect((await pedir('/transactions/pending/search')).corpo.today).toBe('2026-12-31')
  })

  describe('POST /categories', () => {
    async function criar(corpo: unknown) {
      const resposta = await fetch(`${BASE}/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
      })

      return { status: resposta.status, corpo: await resposta.json() }
    }

    it('cria com 201, tira os espaços do nome e entra na lista', async () => {
      expect(await criar({ name: '  Transporte  ', kind: 'despesa' })).toEqual({
        status: 201,
        corpo: { id: 11, name: 'Transporte', kind: 'despesa' },
      })
      expect((await pedir('/categories')).corpo.at(-1)).toEqual({ id: 11, name: 'Transporte', kind: 'despesa' })
    })

    it('sem kind, vale despesa', async () => {
      expect((await criar({ name: 'Transporte' })).corpo.kind).toBe('despesa')
    })

    it.each([
      ['nome em branco', { name: '   ' }, 400, 'o nome da categoria é obrigatório'],
      ['kind inválido', { name: 'Transporte', kind: 'outro' }, 400, 'kind inválido. Use receita, despesa.'],
      ['nome repetido', { name: 'Doações', kind: 'despesa' }, 409, 'já existe uma categoria com esse nome'],
    ])('recusa %s', async (_caso, corpo, status, mensagem) => {
      expect(await criar(corpo)).toEqual({ status, corpo: { error: mensagem } })
    })
  })

  it('respeita a falha forçada', async () => {
    armarFalha({ metodo: 'GET', caminho: '/categories', status: 500 })

    expect((await pedir('/categories')).status).toBe(500)
    expect((await pedir('/projects')).status).toBe(200)
  })
})
