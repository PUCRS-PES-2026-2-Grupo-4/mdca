import { describe, expect, it } from 'vitest'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { definirHoje } from '../../../../mocks/relogio.ts'
import { hojeQueryOptions, obterHoje } from './obter-hoje.ts'

describe('obterHoje', () => {
  it('devolve a data do backend em ISO', async () => {
    expect(await obterHoje()).toBe('2026-08-25')
  })

  it('acompanha o relógio do servidor, não o da máquina', async () => {
    definirHoje('2027-01-03')

    expect(await obterHoje()).toBe('2027-01-03')
  })

  it('propaga o erro do servidor', async () => {
    armarFalha({ metodo: 'GET', caminho: '/today', status: 500, vezes: 1 })

    await expect(obterHoje()).rejects.toMatchObject({ status: 500 })
  })

  it('fica entre as referências: escrita no financeiro não a invalida', () => {
    expect(hojeQueryOptions().queryKey).toEqual(['financeiro', 'referencias', 'hoje'])
  })
})
