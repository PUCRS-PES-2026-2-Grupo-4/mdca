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

  it('GET /accounts, /partners e /projects devolvem arrays de { id, name }', async () => {
    const contas = await pedir('/accounts')
    const parceiros = await pedir('/partners')
    const projetos = await pedir('/projects')

    expect(contas.corpo).toHaveLength(4)
    expect(contas.corpo[0]).toEqual({ id: 1, name: 'Conta Corrente — Banco do Brasil' })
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

  it('respeita a falha forçada', async () => {
    armarFalha({ metodo: 'GET', caminho: '/categories', status: 500 })

    expect((await pedir('/categories')).status).toBe(500)
    expect((await pedir('/projects')).status).toBe(200)
  })
})
